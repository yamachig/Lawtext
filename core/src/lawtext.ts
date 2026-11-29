import { parse } from "./parser/lawtext.ts";
import * as renderer from "./renderer/index.ts";
import renderLawtext from "./renderer/lawtext.ts";
import type { Analysis } from "./analyzer/index.ts";
import { analyze as analyzeEL } from "./analyzer/index.ts";
import loadEL from "./node/el/loadEL.ts";
import { xmlToEL } from "./node/el/xmlToEL.ts";
import type { JsonEL } from "./node/el/jsonEL.ts";
import type * as std from "./law/std/index.ts";
import { assertNever } from "./util/index.ts";
import formatXML from "./util/formatXml.ts";
import type { VirtualLine } from "./parser/std/virtualLine.ts";
import { fetchLawData } from "./data/loaders/FetchElawsLoader.ts";
import type { figPDFTypes } from "./renderer/common/docx/FigDataManager.ts";
import FigDataManager from "./renderer/common/docx/FigDataManager.ts";
import { getPdfjs } from "./renderer/common/docx/getPdfjs.js";
import type { WithControlEl } from "./node/el/elToXML.ts";
import { analysisControlElFilter } from "./node/el/controls/index.ts";
import { withoutAmendSupplProvisions } from "./renderer/rules/law.tsx";

export { configurePdfjs } from "./renderer/common/docx/getPdfjs.js";
export type { PdfjsModule, PdfjsOptions } from "./renderer/common/docx/getPdfjs.js";

export const intypeChoices = ["fromext", "lawtext", "xml", "json"] as const;
export const outtypeChoices = ["fromext", "lawtext", "xml", "json", "html", "htmlfragment", "docx"] as const;
export const controlChoices = ["none", "all", "analysis"] as const;
type ToSingleKeyObj<T extends string | number | symbol, V> = T extends unknown ? {[K in T]: V} : never;
export interface RunArgs {
    input: { elaws: string } | ToSingleKeyObj<Exclude<(typeof intypeChoices)[number], "fromext">, string>;
    outtypes: Exclude<(typeof outtypeChoices)[number], "fromext">[];
    analyze: boolean;
    format: boolean;
    control: (typeof controlChoices)[number];
    figpdf: (typeof figPDFTypes)[number],
    includeAmendSupplProvisions: boolean,
}

export const runHelp = `\
usage: lawtext.run(<options>)

example: lawtext.run({ input: {elaws:"405AC0000000088"}, outtypes: ["lawtext"] }).then(r => console.log(r.lawtext))

options:
    input: { elaws: string } | { lawtext: string } | { xml: string } | { json: string }
        # For \`elaws\` input, specify lawID or lawNum to be requested to e-LAWS API.
    outtypes: ("lawtext" | "xml" | "json" | "html" | "htmlfragment" | "docx")[]
        # Specify the output types.
    figpdf: "srcText" | "embed" | "render" | "embedAndRender" [default: "embed"]
        # (Only applicable for the combination of \`elaws\` input and \`docx\` output.)
        # Specify how to process embedded PDF files.
    includeAmendSupplProvisions: boolean [default: true]
        # If false, remove the amendment supplementary provisions
        # (\`SupplProvision\` elements with \`AmendLawNum\`) before analysis and output.
    analyze: boolean [default: false]
        # If true, conduct the analysis process.
    format: boolean [default: false]
        # If true, format the XML or JSON output.
    control: "none" | "all" | "analysis" [default: "none"]
        # Specify which control elements to emit in XML or JSON output.
        #   "none": Do not emit any control elements.
        #   "all": Emit all control elements with all attributes.
        #   "analysis": Emit only the control elements representing the analysis results
        #     (____Declaration, ____VarRef, ____LawRef and ____PF) with limited attributes.
`;

export interface RunResult {
    virtuallines: VirtualLine[],
    analysis: Analysis,
    docx: Uint8Array | Buffer,
    lawtext: string,
    xml: string,
    json: JsonEL,
    html: string,
    htmlfragment: string,
}

export const run = async (args: RunArgs) => {
    const requiredKeys = ["input", "outtypes"] as const;
    const missingKeys = requiredKeys.filter(k => !(k in args));
    if (missingKeys.length !== 0) {
        const message = `Please specify ${missingKeys.join(", ")}`;
        throw new Error(message);
    }

    const {
        input,
        outtypes,
        figpdf = "embed",
        analyze = false,
        format = false,
        control = "none",
        includeAmendSupplProvisions = true,
    } = args;

    let withControlEl: WithControlEl;
    if (control === "none") {
        withControlEl = false;
    } else if (control === "all") {
        withControlEl = true;
    } else if (control === "analysis") {
        withControlEl = analysisControlElFilter;
    } else { throw assertNever(control); }

    const ret: Partial<RunResult> = {};

    let law: std.Law;
    let figDataManager: FigDataManager | undefined = undefined;
    if ("elaws" in input) {
        const needsFig = outtypes.includes("docx");
        const lawData = await fetchLawData(input.elaws, { includeAttachedFileContent: needsFig });

        law = xmlToEL(lawData.xml) as std.Law;
        if (!includeAmendSupplProvisions) law = withoutAmendSupplProvisions(law);
        if (needsFig) {
            if (figpdf === "render" || figpdf === "embedAndRender") {
                try {
                    await getPdfjs();
                } catch {
                    throw new Error(`\
PDF.js not found.
If you are using the Lawtext CLI prebuilt: As the current limitation of the prebuilt "lawtext_cli.mjs", it cannot render PDF. Please run Lawtext CLI as an NPM package like: "npx lawtext"
`);
                }
            }
            figDataManager = await FigDataManager.create({ lawXMLStruct: lawData, subsetLaw: law, figPDFType: figpdf });
        }
    } else if ("xml" in input) {
        law = xmlToEL(input.xml) as std.Law;
    } else if ("json" in input) {
        const rawLaw = JSON.parse(input.json) as JsonEL;
        try {
            law = loadEL(rawLaw) as std.Law;
        } catch (e) {
            console.error("[loading json at main]", e);
            throw e;
        }
    } else if ("lawtext" in input) {
        try {
            const result = parse(input.lawtext);
            law = result.value;
            for (const error of result.errors) {
                console.error(error);
            }
            ret["virtuallines"] = result.virtualLines;
        } catch (e) {
            console.error("[parsing lawtext at main]", e);
            throw e;
        }
    } else { throw assertNever(input); }

    if (!includeAmendSupplProvisions) {
        law = withoutAmendSupplProvisions(law);
    }

    if (analyze) {
        const analysis = await analyzeEL({ elToBeModified: law });
        ret["analysis"] = analysis;
    }

    for (const outtype of new Set(outtypes)) {
        if (outtype === "docx") {
            const u8 = await renderer.renderDocxAsync(law.json(), { figDataManager });
            ret[outtype] = u8;
        } else if (outtype === "lawtext") {
            const outtext = renderLawtext(law);
            ret[outtype] = outtext;
        } else if (outtype === "xml") {
            let outtext = renderer.renderXML(law, withControlEl);
            if (format) {
                outtext = formatXML(outtext);
            }
            ret[outtype] = outtext;
        } else if (outtype === "json") {
            ret[outtype] = law.json(withControlEl, control === "all");
        } else if (outtype === "html") {
            const outtext = renderer.renderHTML(law);
            ret[outtype] = outtext;
        } else if (outtype === "htmlfragment") {
            const outtext = renderer.renderHTMLfragment(law);
            ret[outtype] = outtext;
        } else { throw assertNever(outtype); }
    }

    return ret;
};

run.help = runHelp;
