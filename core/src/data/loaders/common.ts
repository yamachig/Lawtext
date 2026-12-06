import type { BaseLawInfo, LawList } from "../lawinfo.ts";
import { LawInfo, LawListGenerator } from "../lawinfo.ts";

export interface LawInfosStruct {
    lawInfos: LawInfo[],
    lawInfosByLawnum: { [index: string]: LawInfo[] },
    lawInfosByLawID: { [index: string]: LawInfo[] },
}

export interface PictBlob {
    buf: ArrayBuffer,
    type: string,
}

export type PictDownloadProgress =
    | { method: "each", current: number, length: number, item: string }
    | { method: "bulk", stage: "waitingResponse" }
    | { method: "bulk", stage: "receiving", receivedBytes: number, totalBytes: number | null }
    | { method: "bulk", stage: "extracting" };

export abstract class LawXMLStruct {
    public abstract get xml(): string;
    public abstract getPictFileOrBlobURL(src: string): Promise<{url: string, type: string} | null>;
    public abstract getPictBlob(src: string): Promise<PictBlob | null>;

    public async getPictBlobs(
        srcs: string[],
        onProgress?: (progress: PictDownloadProgress) => unknown,
    ): Promise<Map<string, PictBlob | null>> {
        const uniqueSrcs = [...new Set(srcs)];
        const ret = new Map<string, PictBlob | null>();
        for (const [current, src] of uniqueSrcs.entries()) {
            onProgress?.({ method: "each", current, length: uniqueSrcs.length, item: src });
            ret.set(src, await this.getPictBlob(src));
        }
        return ret;
    }
    // public clean(): void {
    /* */
    // }
}

export abstract class Loader {
    public abstract loadLawInfosStruct(): Promise<LawInfosStruct>;
    public abstract loadBaseLawInfosFromCSV(): Promise<BaseLawInfo[]>;
    public abstract loadLawXMLStructByInfo(info: BaseLawInfo): Promise<LawXMLStruct>;

    protected _cache = {
        lawListStruct: null as LawInfosStruct | null,
    };

    public async cacheLawListStruct(): Promise<LawInfosStruct> {
        if (this._cache.lawListStruct === null) {
            console.info("### Loading law list into cache... ###");
            this._cache.lawListStruct = await this.loadLawInfosStruct();
            console.info(`### Loaded law list into cache (${this._cache.lawListStruct.lawInfos.length} items) ###`);
        }
        return this._cache.lawListStruct;
    }

    public async getLawInfoByLawNum(lawNum: string): Promise<LawInfo | null> {
        const { lawInfosByLawnum } = await this.cacheLawListStruct();
        if (!(lawNum in lawInfosByLawnum)) return null;
        const lawInfos = lawInfosByLawnum[lawNum];
        if (lawInfos.length > 1) console.warn(`getLawInfoByLawNum: ${lawInfos.length} items match for lawNum "${lawNum}".`);
        for (const lawInfo of lawInfos) {
            if (lawInfo.Enforced) {
                return lawInfo;
            }
        }
        return lawInfos[0];
    }

    public async getLawInfoByLawID(lawID: string): Promise<LawInfo | null> {
        const { lawInfosByLawID } = await this.cacheLawListStruct();
        if (!(lawID in lawInfosByLawID)) return null;
        const lawInfos = lawInfosByLawID[lawID];
        if (lawInfos.length > 1) console.warn(`getLawInfoByLawID: ${lawInfos.length} items match for LawID "${lawID}".`);
        for (const lawInfo of lawInfos) {
            if (lawInfo.Enforced) {
                return lawInfo;
            }
        }
        return lawInfos[0];
    }

    public async getLawInfoByLawIDOrLawNum(lawIDOrLawNum: string): Promise<LawInfo | null> {
        const byLawID = await this.getLawInfoByLawID(lawIDOrLawNum);
        if (byLawID) return byLawID;
        return this.getLawInfoByLawNum(lawIDOrLawNum);
    }

    public async makeLawListFromBaseLawInfos(
        baseLawInfos: BaseLawInfo[],
        onProgress: (ratio: number, message: string) => void = () => undefined,
    ): Promise<LawList> {

        const progress = (() => {
            let currentRatio = 0;
            let currentMessage = "";
            return (ratio?: number, message?: string) => {
                currentRatio = ratio ?? currentRatio;
                currentMessage = message ?? currentMessage;
                onProgress(currentRatio, currentMessage);
            };
        })();

        let currentLength = 0;
        progress(0, "");
        const generator = new LawListGenerator();
        for (const baseLawInfo of baseLawInfos) {
            progress(currentLength / baseLawInfos.length, `${baseLawInfo.LawNum}：${baseLawInfo.LawTitle}`);
            const { xml } = await this.loadLawXMLStructByInfo(baseLawInfo);
            if (xml === null) {
                console.error("XML cannot fetched", baseLawInfo);
                continue;
            }
            const lawInfo = LawInfo.fromBaseLawInfo(baseLawInfo);
            lawInfo.addReferencingLawNums(xml);
            generator.add(lawInfo);
            currentLength++;
        }
        progress(undefined, "Analyzing references...");
        generator.setReferences();
        progress(1);
        progress(undefined, "Generating list...");

        return generator.getList();
    }
}

export const jsonTextToLawInfos = (text: string): LawInfosStruct => {
    const json = JSON.parse(text) as LawList;
    for (const [i, h] of LawInfo.getHeader().entries()) {
        if (json.header[i] !== h) throw new Error("List header mismatch");
    }
    const lawInfos = json.body.map(LawInfo.fromTuple);
    const [lawInfosByLawnum, lawInfosByLawID] = lawInfosToByLawnumAndID(lawInfos);
    return { lawInfos, lawInfosByLawnum, lawInfosByLawID };
};

export const lawInfosToByLawnumAndID = (lawInfos: LawInfo[]): [
    lawInfosByLawnum: {[index: string]: LawInfo[]},
    lawInfosByLawID: {[index: string]: LawInfo[]},
] => {
    const lawInfosByLawnum: { [index: string]: LawInfo[] } = {};
    const lawInfosByLawID: { [index: string]: LawInfo[] } = {};
    for (const lawInfo of lawInfos) {
        if (!(lawInfo.LawNum in lawInfosByLawnum)) lawInfosByLawnum[lawInfo.LawNum] = [];
        lawInfosByLawnum[lawInfo.LawNum].push(lawInfo);
        if (!(lawInfo.LawID in lawInfosByLawID)) lawInfosByLawID[lawInfo.LawID] = [];
        lawInfosByLawID[lawInfo.LawID].push(lawInfo);
    }
    return [lawInfosByLawnum, lawInfosByLawID];
};


export const csvTextToLawInfos = (text: string): BaseLawInfo[] => {
    const csv = parseCSVList(text);
    if (csv === null) throw new Error("Text cannot be parsed");
    return csv.map(row => {
        const longID = /\/law\/(\w+\/\w+)/.exec(row["本文URL"])?.[1].replace("/", "_") ?? "";
        const lawInfo: BaseLawInfo = {
            LawID: row["法令ID"],
            LawNum: row["法令番号"],
            LawTitle: row["法令名"],
            Enforced: row["未施行"] === "",
            Path: longID,
            XmlName: `${longID}.xml`,
        };
        return lawInfo;
    });
};

const parseCSV = (origText: string) => {
    const text = origText.replace(/\r\n/g, "\n").replace(/\r/g, "\n").trimRight() + "\n";
    const lines: string[][] = [];
    let line: string[] = [];
    let inQuote = false;
    let startPos = 0;
    let i = 0;
    while (i < text.length) {
        if (inQuote) {
            if (text[i] === "\"") {
                if (text[i + 1] === "," || text[i + 1] === "\n") {
                    line.push(text.slice(startPos, i));
                    i = i + 2;
                    inQuote = false;
                    startPos = i;
                } else {
                    console.error(`No comma after quote end (pos ${i + 1})`);
                    console.error(text.slice(i - 20, i + 20));
                    inQuote = false;
                    i++;
                }
            } else {
                i++;
            }
        } else {
            if (text[i] === "\"") {
                if (i === startPos) {
                    inQuote = true;
                    i++;
                } else {
                    console.error(`Irregular quote start (pos ${i + 1})`);
                    console.error(text.slice(i - 20, i + 20));
                    inQuote = true;
                    i++;
                }
            } else if (text[i] === ",") {
                line.push(text.slice(startPos, i));
                i++;
                startPos = i;
            } else if (text[i] === "\n") {
                line.push(text.slice(startPos, i));
                lines.push(line);
                line = [];
                i++;
                startPos = i;
            } else {
                i++;
            }
        }
    }
    return lines;
};

const parseCSVList = (text: string): Record<string, string>[] | null => {
    // const [headerStr, ...rowStrs] = text.split(/\r?\n/);
    const [header, ...rows] = parseCSV(text);
    // const header = headerStr.split(",");
    const rowItems = rows.map((row, rowI) => {
        // const row = rowStr.split(",");
        if (row.length !== header.length) {
            console.error(`Column mismatch: row ${rowI + 1}`);
        }
        const ret: Record<string, string> = {};
        for (const [i, h] of header.entries()) {
            ret[h] = i < row.length ? row[i] : "";
        }
        return ret;
    });
    return rowItems;
};
