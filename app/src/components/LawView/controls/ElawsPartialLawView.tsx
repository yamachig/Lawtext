import * as std from "lawtext/dist/src/law/std/index.js";
import { xmlToEL } from "lawtext/dist/src/node/el/xmlToEL.js";
import { detectPointers } from "lawtext/dist/src/analyzer/detectPointers.js";
import type { HTMLComponentProps } from "lawtext/dist/src/renderer/common/html.js";
import { HTMLAnyELs } from "lawtext/dist/src/renderer/rules/any.js";
import * as elawsApi from "lawtext/dist/src/elawsOpenapi/index.js";
import React from "react";
import { decodeBase64 } from "lawtext/dist/src/util/index.js";
import parsePath from "lawtext/dist/src/path/v1/parse.js";
import { KanaMode, parseNamedNum } from "lawtext/dist/src/law/num.js";
import type { PathFragment, PathFragmentLaw } from "lawtext/dist/src/path/v1/common.js";


export interface ElawsPartialLawViewProps {
    lawNum: string,
    lawTitle?: string,
    targetPath: string,
    textFragments?: string[],
}

type ElementPathFragment = Exclude<PathFragment, PathFragmentLaw>;

const pathFragmentToElmFragment = (fragment: ElementPathFragment): string => {
    const num = fragment.num ?? fragment.attr.find(({ key }) => key === "Num")?.value ?? null;
    return (num !== null) ? `${fragment.tag}_${num}` : `${fragment.tag}[${fragment.nth ?? "1"}]`;
};

const elementPathFragmentsOf = (targetPath: string): ElementPathFragment[] | null => {
    const result = parsePath(targetPath);
    if (!result.ok) return null;
    const pathFragments = result.value.filter((f): f is ElementPathFragment => f.type !== "LAW");
    return pathFragments.length === 0 ? null : pathFragments;
};

const elmOf = (pathFragments: ElementPathFragment[], elmFragments: string[]): string => (
    (pathFragments[0].type !== "TOPLEVEL" ? ["MainProvision", ...elmFragments] : elmFragments).join("-")
);

export const targetPathToElm = (targetPath: string): string | null => {
    const pathFragments = elementPathFragmentsOf(targetPath);
    if (!pathFragments) return null;
    return elmOf(pathFragments, pathFragments.map(pathFragmentToElmFragment));
};

const fetchLawFullText = async (lawNum: string, elm: string | null): Promise<{ el: std.StdEL, lawTitle?: string } | null> => {
    const { data } = await elawsApi.getLawData({
        path: {
            law_id_or_num_or_revision_id: lawNum,
        },
        query: {
            response_format: "json",
            law_full_text_format: "xml",
            ...(elm !== null ? { elm } : { omit_amendment_suppl_provision: true }),
        },
    });
    if (typeof data?.law_full_text !== "string") return null;
    return {
        el: xmlToEL(new TextDecoder().decode(decodeBase64(data.law_full_text))) as std.StdEL,
        lawTitle: data.revision_info?.law_title,
    };
};

type AppdxItemTag = (typeof std.appdxItemTags)[number] | (typeof std.supplProvisionAppdxItemTags)[number];

const isAppdxItemTag = (tag: string): tag is AppdxItemTag => (
    (std.appdxItemTags as readonly string[]).includes(tag)
    || (std.supplProvisionAppdxItemTags as readonly string[]).includes(tag)
);

const appdxItemTitleTagOf = (tag: AppdxItemTag): string => (
    (std.appdxItemTags as readonly string[]).includes(tag)
        ? std.appdxItemTitleTags[(std.appdxItemTags as readonly string[]).indexOf(tag)]
        : std.supplProvisionAppdxItemTitleTags[(std.supplProvisionAppdxItemTags as readonly string[]).indexOf(tag)]
);

interface AppdxItemTarget {
    name: string,
    appdxItemFragments: ElementPathFragment[],
    innerFragments: ElementPathFragment[],
}

const appdxItemTargetOf = (targetPath: string, textFragments: string[]): AppdxItemTarget | null => {
    const pathFragments = elementPathFragmentsOf(targetPath);
    if (!pathFragments) return null;
    const appdxItemIndex = pathFragments.findIndex(f => isAppdxItemTag(f.tag));
    if (appdxItemIndex < 0) return null;
    const innerFragments = pathFragments.slice(appdxItemIndex + 1);
    const name = textFragments[textFragments.length - 1 - innerFragments.length];
    if (name === undefined || std.parseAppdxItemName(name) === null) return null;
    return { name, appdxItemFragments: pathFragments.slice(0, appdxItemIndex + 1), innerFragments };
};

const appdxItemElmByOrderOf = (appdxItemFragments: ElementPathFragment[]): string | null => {
    const last = appdxItemFragments[appdxItemFragments.length - 1];
    if (last.num === null || !/^\d+$/.test(last.num)) return null;
    return elmOf(appdxItemFragments, [
        ...appdxItemFragments.slice(0, -1).map(pathFragmentToElmFragment),
        `${last.tag}[${last.num}]`,
    ]);
};

const appdxItemTitleMatchesName = (el: std.StdEL, name: string): boolean => {
    if (!std.isAppdxItem(el) && !std.isSupplProvisionAppdxItem(el)) return false;
    const title = (el.children as (std.StdEL | string)[]).find(c => std.isAppdxItemTitle(c) || std.isSupplProvisionAppdxItemTitle(c));
    return title !== undefined && std.appdxItemTitleMatchesName(title.text(), name);
};

const appdxItemsByTitleInLaw = (law: std.StdEL, target: AppdxItemTarget): std.StdEL[] => {
    const lawBody = std.isLaw(law) ? law.children.find(std.isLawBody) : undefined;
    if (!lawBody) return [];
    const parent = target.appdxItemFragments[0].tag === "SupplProvision"
        ? lawBody.children.find(c => std.isSupplProvision(c) && !c.attr.AmendLawNum)
        : lawBody;
    return ((parent?.children ?? []) as std.StdEL[]).filter(c => appdxItemTitleMatchesName(c, target.name));
};

const titleNumMatches = (el: std.StdEL, num: string): boolean => {
    if (!std.isParagraphItem(el)) return (el.attr as { Num?: string }).Num === num;
    const title = (el.children as (std.StdEL | string)[]).find(std.isParagraphItemTitle)?.text() ?? "";
    return [KanaMode.Iroha, KanaMode.Aiu].some(kanaMode => parseNamedNum(title, kanaMode) === num);
};

const findByPathFragmentsWithTitle = (el: std.StdEL, fragments: ElementPathFragment[]): std.StdEL | null => {
    if (fragments.length === 0) return el;
    const [fragment, ...rest] = fragments;
    const num = fragment.num ?? fragment.attr.find(({ key }) => key === "Num")?.value ?? null;
    const candidates: std.StdEL[] = [];
    const collect = (parent: std.StdEL) => {
        for (const child of parent.children) {
            if (typeof child === "string") continue;
            if (child.tag === fragment.tag) candidates.push(child as std.StdEL);
            else collect(child as std.StdEL);
        }
    };
    collect(el);
    const found = (num !== null)
        ? candidates.find(c => titleNumMatches(c, num))
        : candidates[Number(fragment.nth ?? "1") - 1];
    return found ? findByPathFragmentsWithTitle(found, rest) : null;
};

type FetchedELs = { els: std.StdEL[], lawTitle?: string };

const fetchInsideAppdxItem = async (lawNum: string, appdxItemElm: string, innerFragments: ElementPathFragment[]): Promise<FetchedELs | null> => {
    if (innerFragments.length === 1) {
        const [fragment] = innerFragments;
        const fetched = await fetchLawFullText(lawNum, `${appdxItemElm}-${pathFragmentToElmFragment(fragment)}`);
        if (fetched && (fragment.num === null || titleNumMatches(fetched.el, fragment.num))) {
            return { els: [fetched.el], lawTitle: fetched.lawTitle };
        }
    }
    const appdxItem = await fetchLawFullText(lawNum, appdxItemElm);
    const el = appdxItem && findByPathFragmentsWithTitle(appdxItem.el, innerFragments);
    return el ? { els: [el], lawTitle: appdxItem.lawTitle } : null;
};

const fetchAppdxItemTarget = async (lawNum: string, target: AppdxItemTarget): Promise<FetchedELs | null> => {
    const { appdxItemFragments, innerFragments } = target;
    const appdxItemTag = appdxItemFragments[appdxItemFragments.length - 1].tag as AppdxItemTag;

    const appdxItemElmByNum = elmOf(appdxItemFragments, appdxItemFragments.map(pathFragmentToElmFragment));
    const appdxItemElmByOrder = appdxItemElmByOrderOf(appdxItemFragments);
    for (const appdxItemElm of new Set([appdxItemElmByNum, appdxItemElmByOrder])) {
        if (appdxItemElm === null) continue;
        if (innerFragments.length === 0) {
            const fetched = await fetchLawFullText(lawNum, appdxItemElm);
            if (fetched && appdxItemTitleMatchesName(fetched.el, target.name)) {
                return { els: [fetched.el], lawTitle: fetched.lawTitle };
            }
        } else {
            const title = await fetchLawFullText(lawNum, `${appdxItemElm}-${appdxItemTitleTagOf(appdxItemTag)}`);
            if (title && std.appdxItemTitleMatchesName(title.el.text(), target.name)) {
                return fetchInsideAppdxItem(lawNum, appdxItemElm, innerFragments);
            }
        }
    }

    const wholeLaw = await fetchLawFullText(lawNum, null);
    if (!wholeLaw) return null;
    const els = appdxItemsByTitleInLaw(wholeLaw.el, target)
        .map(appdxItem => findByPathFragmentsWithTitle(appdxItem, innerFragments))
        .filter(el => el !== null);
    if (els.length === 0) return null;
    return { els: innerFragments.length === 0 ? els : [els[0]], lawTitle: wholeLaw.lawTitle };
};

const fetchTargetELs = async (lawNum: string, targetPath: string, textFragments: string[]): Promise<FetchedELs | null> => {
    const appdxItemTarget = appdxItemTargetOf(targetPath, textFragments);
    if (appdxItemTarget) return fetchAppdxItemTarget(lawNum, appdxItemTarget);
    const elm = targetPathToElm(targetPath);
    if (elm === null) return null;
    const fetched = await fetchLawFullText(lawNum, elm);
    return fetched && { els: [fetched.el], lawTitle: fetched.lawTitle };
};

const isMainProvisionChild = (el: std.StdEL): el is std.MainProvision["children"][number] => (
    std.isArticle(el)
    || std.isParagraph(el)
    || std.isArticleGroup(el)
);

const paragraphItemTitleTagOf = (tag: (typeof std.paragraphItemTags)[number]) => (
    tag === "Paragraph" ? "ParagraphNum" : `${tag}Title` as const
);

export const ElawsPartialLawView = (props: HTMLComponentProps & ElawsPartialLawViewProps) => {
    const { lawNum, lawTitle: lawTitleProp, targetPath, textFragments, htmlOptions } = props;

    const [{ loading, els }, setState] = React.useState({ loading: true, els: (null as std.StdEL[] | null) });

    const titleText = textFragments ? textFragments.join("") : "";
    const textFragmentsJSON = JSON.stringify(textFragments ?? []);

    React.useEffect(() => {
        let ignore = false;
        (async () => {
            const fetched = await fetchTargetELs(lawNum, targetPath, JSON.parse(textFragmentsJSON) as string[]).catch(e => {
                console.error(e);
                return null;
            });
            if (ignore) return;
            if (!fetched) {
                setState({ loading: false, els: null });
                return;
            }
            const lawTitle = lawTitleProp ?? fetched.lawTitle;
            const [el] = fetched.els;
            if (std.isParagraphItem(el)) {
                let title = el.children.find(std.isParagraphItemTitle);
                if (!title) {
                    title = std.newStdEL(paragraphItemTitleTagOf(el.tag), {}, []) as std.ParagraphItemTitle;
                    (el.children as std.StdEL[]).unshift(title);
                }
                if (titleText) {
                    title.children.splice(0, title.children.length, titleText);
                } else if (title.text() === "" && std.isParagraph(el) && el.attr.Num === "1") {
                    title.children.push("１");
                }
            } else if (std.isArticle(el) && titleText) {
                const title = el.children.find(std.isArticleTitle);
                if (title) {
                    title.children.splice(0, title.children.length, titleText);
                }
            } else if (std.isArticleGroup(el)) {
                const titles = el.children.filter(std.isArticleGroupTitle);
                (el.children as std.StdEL[]).splice(0, el.children.length, ...titles);
            }

            const inMainProvision = isMainProvisionChild(el);
            const law = std.newStdEL("Law", {}, [
                std.newStdEL("LawNum", {}, [lawNum]),
                std.newStdEL("LawBody", {}, [
                    ...(lawTitle ? [std.newStdEL("LawTitle", {}, [lawTitle])] : []),
                    ...(inMainProvision ? [std.newStdEL("MainProvision", {}, [el])] : []),
                ]),
            ]);
            detectPointers(law);
            if (!inMainProvision) fetched.els.forEach(detectPointers);
            setState({ loading: false, els: inMainProvision ? [law] : [law, ...fetched.els] });
        })();
        return () => { ignore = true; };
    }, [targetPath, lawNum, lawTitleProp, textFragmentsJSON, titleText]);

    if (loading) {
        return <div className="text-secondary"><span className="spinner-border" style={{ width: "1em", height: "1em" }}role="status"/> e-Gov法令APIから法令データを取得しています...</div>;
    }

    if (!els) {
        return <div>e-Gov法令APIから法令データを取得できませんでした。</div>;
    }

    return (<HTMLAnyELs els={els} indent={0} {...{ htmlOptions }} />);
};

export default ElawsPartialLawView;
