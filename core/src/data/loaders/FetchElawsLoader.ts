import type { LawInfosStruct, PictBlob, PictDownloadProgress } from "./common.ts";
import { LawXMLStruct } from "./common.ts";
import { lawInfosToByLawnumAndID, Loader } from "./common.ts";
import type { BaseLawInfo } from "../lawinfo.ts";
import { LawInfo } from "../lawinfo.ts";
import * as elawsApi from "../../elawsOpenapi/index.ts";
import { unzip } from "../../util/zip.ts";
import { decodeBase64, pictMimeTypeOf, yieldForRendering } from "../../util/index.ts";

const fetchBaseLawInfosFromElaws = async (): Promise<BaseLawInfo[]> => {
    const lawNameList = (await elawsApi.getLaws({
        throwOnError: true,
        query: {
            limit: 99999,
            omit_current_revision_info: true,
            response_format: "json",
        },
    })).data.laws ?? [];
    return lawNameList
        ?.map(item => {
            const baseLawInfo: BaseLawInfo = {
                LawID: item.law_info?.law_id ?? "",
                LawNum: item.law_info?.law_num ?? "",
                LawTitle: item.revision_info?.law_title ?? "",
                Enforced: true,
                Path: item.law_info?.law_id ?? "",
                XmlName: `${item.law_info?.law_id ?? ""}.xml`,
            };
            return baseLawInfo;
        });
};

export class ElawsLawData extends LawXMLStruct {
    private readonly revisionIDBySrc: Map<string, string>;
    private bulkPicts: Promise<Map<string, PictBlob>> | null = null;
    private readonly eachPicts = new Map<string, Promise<PictBlob | null>>();

    constructor(
        public readonly lawID: string,
        public readonly lawRevisionID: string,
        attachedFiles: elawsApi.AttachedFile[],
        imageData: Uint8Array | null,
        public readonly xml: string,
    ) {
        super();
        this.revisionIDBySrc = new Map(attachedFiles.flatMap(f => f.src ? [[f.src, f.law_revision_id ?? lawRevisionID]] : []));
        if (imageData) this.bulkPicts = unzipPicts(imageData);
    }

    public get attachedFileSrcs(): string[] {
        return [...this.revisionIDBySrc.keys()];
    }

    public async getPictFileOrBlobURL(src: string): Promise<{url: string, type: string} | null> {
        const _buf = await this.getPictBlob(src);
        if (!_buf) return null;
        const { buf, type } = _buf;
        const url = `data:${type};base64,${btoa(new Uint8Array(buf).reduce((s, c) => s + String.fromCharCode(c), ""))}`;
        return { url, type };
    }

    public async getPictBlob(src: string): Promise<PictBlob | null> {
        if (this.bulkPicts) return (await this.bulkPicts).get(src) ?? null;
        const revisionID = this.revisionIDBySrc.get(src);
        if (!revisionID) return null;
        let promise = this.eachPicts.get(src);
        if (!promise) {
            promise = fetchAttachment(revisionID, src);
            this.eachPicts.set(src, promise);
            promise.catch(() => this.eachPicts.delete(src));
        }
        return promise;
    }

    public override async getPictBlobs(
        srcs: string[],
        onProgress?: (progress: PictDownloadProgress) => unknown,
    ): Promise<Map<string, PictBlob | null>> {
        const uniqueSrcs = [...new Set(srcs)];

        if (!this.bulkPicts) {
            const notYetFetched = uniqueSrcs.filter(src => this.revisionIDBySrc.has(src) && !this.eachPicts.has(src));
            if (shouldFetchAllAtOnce(notYetFetched.length, this.revisionIDBySrc.size)) {
                const bulkPicts = fetchBulkPicts(this.lawRevisionID, onProgress);
                this.bulkPicts = bulkPicts;
                bulkPicts.catch(() => {
                    if (this.bulkPicts === bulkPicts) this.bulkPicts = null;
                });
            }
        }

        const ret = new Map<string, PictBlob | null>();

        if (this.bulkPicts) {
            const picts = await this.bulkPicts;
            for (const src of uniqueSrcs) ret.set(src, picts.get(src) ?? null);
            return ret;
        }

        let done = 0;
        const queue = [...uniqueSrcs];
        onProgress?.({ method: "each", current: 0, length: uniqueSrcs.length, item: queue[0] ?? "" });
        const worker = async () => {
            for (let src = queue.shift(); src !== undefined; src = queue.shift()) {
                try {
                    ret.set(src, await this.getPictBlob(src));
                } catch (e) {
                    console.error(`ElawsLawData.getPictBlobs: failed to fetch "${src}"`, e);
                    ret.set(src, null);
                }
                done++;
                onProgress?.({ method: "each", current: done, length: uniqueSrcs.length, item: src });
            }
        };
        await Promise.all(Array.from({ length: eachFetchConcurrency }, worker));
        return new Map(uniqueSrcs.map(src => [src, ret.get(src) ?? null]));
    }
}

const eachFetchConcurrency = 4;

export const shouldFetchAllAtOnce = (notYetFetched: number, total: number): boolean => (
    notYetFetched > total * bulkFetchMinRatio
    || (total <= bulkFetchMaxTotalForCount && notYetFetched > eachFetchMaxCount)
);
const bulkFetchMinRatio = 0.8;
const eachFetchMaxCount = 20;
const bulkFetchMaxTotalForCount = 200;

const toArrayBuffer = (buf: Uint8Array): ArrayBuffer => (
    new Uint8Array(buf).buffer
);

const unzipPicts = async (imageData: Uint8Array): Promise<Map<string, PictBlob>> => {
    const zipData = await unzip(imageData);
    return new Map(Object.entries(zipData).map(([relPath, buf]) => [
        `./${relPath}`,
        { buf: toArrayBuffer(buf), type: pictMimeTypeOf(relPath) },
    ]));
};

const fetchAttachment = async (lawRevisionID: string, src: string): Promise<PictBlob | null> => {
    const { data, error, response } = await elawsApi.getAttachment({
        path: { law_revision_id: lawRevisionID },
        query: { src },
        parseAs: "arrayBuffer",
    });
    if (!response?.ok) {
        if (response?.status === 404) return null;
        throw new Error(`添付ファイル「${src}」を取得できませんでした（${response ? `HTTP ${response.status}` : String(error)}）`);
    }
    return { buf: data as unknown as ArrayBuffer, type: pictMimeTypeOf(src) };
};

const fetchBulkPicts = async (
    lawRevisionID: string,
    onProgress?: (progress: PictDownloadProgress) => unknown,
): Promise<Map<string, PictBlob>> => {
    onProgress?.({ method: "bulk", stage: "waitingResponse" });
    const { data: stream, response } = await elawsApi.getAttachment({
        throwOnError: true,
        path: { law_revision_id: lawRevisionID },
        parseAs: "stream",
    }) as unknown as { data: ReadableStream<Uint8Array>, response: Response };

    const contentLength = Number(response.headers.get("Content-Length"));
    const totalBytes = (!response.headers.has("Content-Encoding") && contentLength > 0) ? contentLength : null;

    const chunks: Uint8Array[] = [];
    let receivedBytes = 0;
    onProgress?.({ method: "bulk", stage: "receiving", receivedBytes, totalBytes });
    const reader = stream.getReader();
    for (let r = await reader.read(); !r.done; r = await reader.read()) {
        chunks.push(r.value);
        receivedBytes += r.value.byteLength;
        onProgress?.({ method: "bulk", stage: "receiving", receivedBytes, totalBytes });
    }

    onProgress?.({ method: "bulk", stage: "extracting" });
    await yieldForRendering();

    const zipData = new Uint8Array(receivedBytes);
    let offset = 0;
    for (const chunk of chunks) {
        zipData.set(chunk, offset);
        offset += chunk.byteLength;
    }
    return unzipPicts(zipData);
};

export interface FetchLawDataOptions {
    includeAttachedFileContent?: boolean,
}

export const fetchLawData = async (
    lawIDOrLawNum: string,
    options: FetchLawDataOptions = {},
): Promise<ElawsLawData> => {
    const { includeAttachedFileContent = false } = options;
    const responseData = (await elawsApi.getLawData({
        throwOnError: true,
        path: {
            law_id_or_num_or_revision_id: lawIDOrLawNum,
        },
        query: {
            include_attached_file_content: includeAttachedFileContent,
            response_format: "json",
            law_full_text_format: "xml",
        },
    })).data;

    const xml = new TextDecoder().decode(decodeBase64((responseData.law_full_text as string) ?? ""));

    const imageDataBase64 = responseData.attached_files_info?.image_data;
    const imageData = (imageDataBase64) ? decodeBase64(imageDataBase64) : null;

    return new ElawsLawData(
        responseData.law_info?.law_id ?? "",
        responseData.revision_info?.law_revision_id ?? "",
        responseData.attached_files_info?.attached_files ?? [],
        imageData,
        xml,
    );
};

export class FetchElawsLoader extends Loader {

    public async loadLawInfosStruct(): Promise<LawInfosStruct> {
        const baseLawInfos = await fetchBaseLawInfosFromElaws();
        const lawInfos = baseLawInfos.map(LawInfo.fromBaseLawInfo);
        const [lawInfosByLawnum, lawInfosByLawID] = lawInfosToByLawnumAndID(lawInfos);
        return { lawInfos, lawInfosByLawnum, lawInfosByLawID };
    }

    public async loadBaseLawInfosFromCSV(): Promise<BaseLawInfo[]> {
        return fetchBaseLawInfosFromElaws();
    }

    public async loadLawXMLStructByInfo(
        lawInfoOrLawIDOrLawNum: BaseLawInfo | string,
        options?: FetchLawDataOptions,
    ): Promise<LawXMLStruct> {
        const LawIDOrLawNum = (
            typeof lawInfoOrLawIDOrLawNum === "string"
                ? lawInfoOrLawIDOrLawNum
                : lawInfoOrLawIDOrLawNum.LawID
        );
        return fetchLawData(LawIDOrLawNum, options);
    }

}

export default FetchElawsLoader;
