import type { SentenceEnvsStruct } from "../../analyzer/getSentenceEnvs.ts";
import type * as std from "../../law/std/index.ts";
import { assertNever, pick } from "../../util/index.ts";
import type { Container } from "../container/index.ts";
import { getContainerType, ContainerType } from "../container/index.ts";
import type { PointerLike, SentenceEnv } from "../container/sentenceEnv.ts";
import type { SentenceTextRange } from "../container/sentenceEnv.ts";
import { enumerateSentenceTexts, sentenceTextPosLt as posLt } from "../container/sentenceEnv.ts";
import { EL } from "../el/index.ts";
import type { ____Declaration, ____PF, ____Pointer } from "../el/controls/index.ts";
import { ____LawNum, ____LawRef, ____VarRef, __Parentheses } from "../el/controls/index.ts";
import { RelPos, sentencePartTargetTypes } from "../el/controls/index.ts";
import makePath from "../../path/v1/make.ts";
import { isReferredByLawKindWord } from "../../law/lawKindWord.ts";
import { articleGroupTags, ownLawOf, parseAppdxItemName, paragraphItemTags, supplProvisionAppdxItemTags } from "../../law/std/helpers.ts";
import { makeTextFragments } from "./textFragments.ts";
import { irohaChars } from "../../law/num.ts";
import { arabicDigits, romanDigits } from "../../parser/cst/rules/lexical.ts";

export interface InternalLocatedInfo {
    type: "internal",
    fragments: {
        fragment: ____PF,
        containers: Container[],
    }[],
}

export interface ExternalLocatedInfo {
    type: "external",
    lawRef: ____LawRef,
    fqPrefixFragments: ____PF[],
    skipSameCount: number,
}

export type LocatedInfo = InternalLocatedInfo | ExternalLocatedInfo;

export interface AppdxPointer {
    pointerText: string,
    el: std.AppdxItem | std.SupplProvisionAppdxItem,
}

export interface LocateOptions {
    force?: boolean,
    declarations: Map<string, ____Declaration>,
    lawRefByDeclarationID: Map<string, ____LawRef>,
}

const overlapsSentenceTextRange = (
    sentenceIndex: number,
    textRange: [number, number],
    targetRange: SentenceTextRange,
): boolean => {
    const start = { sentenceIndex, textOffset: textRange[0] };
    const end = { sentenceIndex, textOffset: textRange[1] };
    return posLt(start, targetRange.end) && posLt(targetRange.start, end);
};

const resolveLawRefFromDeclarationValue = (
    declaration: ____Declaration,
    options: LocateOptions,
    sentenceEnvsStruct: SentenceEnvsStruct,
    visitedDeclarationIDs: Set<string>,
): ____LawRef | null => {
    if (visitedDeclarationIDs.has(declaration.attr.declarationID)) return null;
    visitedDeclarationIDs.add(declaration.attr.declarationID);

    const valueRange = declaration.value?.sentenceTextRange;
    if (!valueRange) return null;

    const candidateELs: EL[] = [];
    for (let sentenceIndex = valueRange.start.sentenceIndex; sentenceIndex <= valueRange.end.sentenceIndex; sentenceIndex++) {
        const sentenceEnv = sentenceEnvsStruct.sentenceEnvs[sentenceIndex];
        if (!sentenceEnv) continue;
        for (const sentenceText of enumerateSentenceTexts(sentenceEnv.el)) {
            const textRange = sentenceEnv.textRageOfEL(sentenceText);
            if (textRange && overlapsSentenceTextRange(sentenceIndex, textRange, valueRange)) {
                candidateELs.push(sentenceText as EL);
            }
        }
    }

    for (const candidateEL of candidateELs.toReversed()) {
        const lawRef = resolveLawRefFromEL(candidateEL, options, sentenceEnvsStruct, visitedDeclarationIDs);
        if (lawRef) return lawRef;
    }

    return null;
};

const resolveLawRefFromEL = (
    el: EL,
    options: LocateOptions,
    sentenceEnvsStruct: SentenceEnvsStruct,
    visitedDeclarationIDs: Set<string> = new Set(),
): ____LawRef | null => {
    if (el instanceof ____LawRef) {
        return el;

    } else if (el instanceof ____VarRef) {
        const directLawRef = options.lawRefByDeclarationID.get(el.attr.declarationID);
        if (directLawRef) return directLawRef;

        const declaration = options.declarations.get(el.attr.declarationID);
        if (declaration) {
            return resolveLawRefFromDeclarationValue(declaration, options, sentenceEnvsStruct, visitedDeclarationIDs);
        }
    }

    for (const sentenceText of [...enumerateSentenceTexts(el)].toReversed()) {
        if (sentenceText === el) continue;
        const lawRef = resolveLawRefFromEL(sentenceText as EL, options, sentenceEnvsStruct, visitedDeclarationIDs);
        if (lawRef) return lawRef;
    }

    return null;
};


const writtenLawNameOf = (pointerLike: [____VarRef, ____LawRef] | ____LawRef): string => {
    if (Array.isArray(pointerLike)) return pointerLike[0].attr.refName;
    return pointerLike.children.filter(c => !(c instanceof __Parentheses || c instanceof ____LawNum)).map(c => (typeof c === "string" ? c : c.text())).join("");
};

const reSubitemName = /^([(（]?)(.*?)[)）]?$/;
const reIroha = new RegExp(`^[${irohaChars}]$`);
const reArabicDigits = new RegExp(`^[${arabicDigits}]+$`);
const reRomanDigits = new RegExp(`^[${romanDigits}]+$`);

// e.g. "イ" -> "iroha", "（１）" -> "parenthesized-digits", "（ｉ）" -> "parenthesized-roman", "（ロ）" -> "parenthesized-iroha"
const subitemNameFormOf = (name: string): string => {
    const [, opening, inner] = reSubitemName.exec(name) ?? ["", "", name];
    const kind = (
        reIroha.test(inner) ? "iroha"
            : reArabicDigits.test(inner) ? "digits"
                : reRomanDigits.test(inner) ? "roman"
                    : "other"
    );
    return `${opening ? "parenthesized-" : ""}${kind}`;
};

// A subitem ("イ", "（１）", "（ｉ）") is at the level next to its parent ("第二号イ" -> Subitem1, "イ（１）" -> Subitem2).
const nextParagraphItemTagOf = (parentTag: string): string | null => {
    const parentIndex = (paragraphItemTags as readonly string[]).indexOf(parentTag);
    if (parentIndex < paragraphItemTags.indexOf("Item")) return null;
    return paragraphItemTags[parentIndex + 1] ?? null;
};

export const externalPathTagOf = (fragment: ____PF, parentPath: string): string | null => {
    const { targetType } = fragment.attr;
    if (targetType === "SUBITEM") {
        const parentTag = /^[A-Za-z]+\d*/.exec(parentPath.split("/").at(-1) ?? "")?.[0] ?? null;
        if (parentTag === null) return null;
        return nextParagraphItemTagOf(parentTag);
    } else if (targetType === "APPDX") {
        if (parentPath !== "") return null;
        const tag = parseAppdxItemName(fragment.attr.name)?.tag ?? null;
        if (tag === null) return null;
        return (supplProvisionAppdxItemTags as readonly string[]).includes(tag)
            ? `SupplProvision/${tag}`
            : tag;
    } else if ((externalPathTagTargetTypes as readonly string[]).includes(targetType)) {
        return targetType;
    } else {
        return null;
    }
};

const externalPathTagTargetTypes = [...articleGroupTags, "Article", "Paragraph", "Item", "SupplProvision"] as const;

export class PointerEnv {
    public namingParent: PointerEnv | null = null;
    public namingChildren: PointerEnv[] = [];

    public seriesPrev: PointerEnv | null = null;
    public seriesNext: PointerEnv | null = null;

    public located: LocatedInfo | null = null;

    private _locating = false;

    public pointer: ____Pointer;
    public sentenceEnv: SentenceEnv;
    public sentenceEnvsStruct: SentenceEnvsStruct;
    public appdxPointers: AppdxPointer[];

    public constructor(options: {
        pointer: ____Pointer,
        sentenceEnv: SentenceEnv,
        sentenceEnvsStruct: SentenceEnvsStruct,
        appdxPointers: AppdxPointer[],
    }) {
        this.pointer = options.pointer;
        this.sentenceEnv = options.sentenceEnv;
        this.sentenceEnvsStruct = options.sentenceEnvsStruct;
        this.appdxPointers = options.appdxPointers;
    }

    public json() {
        return {
            pointer: this.pointer.json(true),
            located: (
                (this.located?.type === "internal")
                    ? {
                        ...this.located,
                        fragments: this.located.fragments.map(f => ({
                            // fragment: f.fragment.json(true),
                            text: f.fragment.text(),
                            containers: f.containers.map(c => c.containerID),
                        })),
                    }
                    : (this.located?.type === "external")
                        ? {
                            ...this.located,
                            fqPrefixFragments: this.located.fqPrefixFragments.map(f => f.text()),
                            lawRef: this.located.lawRef && pick(this.located.lawRef.attr, "suggestedLawTitle", "lawNum"),
                        }
                        : null
            ),
            namingParent: this.namingParent ? this.namingParent.pointer.text() : null,
            namingChildren: this.namingChildren.map(c => c.pointer.text()),
            seriesPrev: this.seriesPrev ? this.seriesPrev.pointer.text() : null,
            seriesNext: this.seriesNext ? this.seriesNext.pointer.text() : null,
        };
    }

    public locate(options: LocateOptions) {
        const {
            force,
            declarations,
            lawRefByDeclarationID,
        } = {
            force: false,
            ...options,
        };

        if (this.located && !force) return;

        if (this._locating) return;

        let newLocated: LocatedInfo | null;
        this._locating = true;
        try {
            newLocated = this.getLocated({ force, declarations, lawRefByDeclarationID });
        } finally {
            this._locating = false;
        }

        if (newLocated) {
            this.located = newLocated;

            for (const fragment of this.pointer.fragments()) {
                delete fragment.attr.targetScope;
                delete fragment.attr.targetLawNum;
                delete fragment.attr.targetPath;
                delete fragment.attr.targetPaths;
                delete fragment.attr.targetContainerID;
                delete fragment.attr.targetContainerIDs;
                delete fragment.attr.targetTextFragments;
                delete fragment.attr.targetSuggestedLawTitle;
            }

            if (this.located.type === "internal") {
                const namedTextByContainer = new Map<Container, string>();
                for (const { fragment, containers } of this.located.fragments) {
                    if (containers.length === 1 && fragment.attr.relPos === RelPos.NAMED && fragment.attr.targetType !== "Law") {
                        namedTextByContainer.set(containers[0], fragment.attr.name);
                    }
                }

                for (const { fragment, containers } of this.located.fragments) {
                    fragment.attr.targetScope = "internal";
                    if (containers.length === 1) {
                        fragment.attr.targetTextFragments = JSON.stringify(makeTextFragments(containers[0], { namedTextByContainer }));
                    } else if (containers.length > 1) {
                        const parentTextFragments = makeTextFragments(containers[0], { namedTextByContainer }).slice(0, -1);
                        fragment.attr.targetTextFragments = JSON.stringify([...parentTextFragments, fragment.attr.name]);
                    }
                    if (containers.length === 1) {
                        fragment.attr.targetContainerID = containers[0].containerID;
                        fragment.attr.targetPath = makePath(containers[0], { useAlias: false });
                    } else if (containers.length > 1) {
                        fragment.attr.targetContainerIDs = JSON.stringify(containers.map(c => c.containerID));
                        fragment.attr.targetPaths = JSON.stringify(containers.map(c => makePath(c, { useAlias: false })));
                    }
                }
            } else if (this.located.type === "external") {
                const lawNum = this.located.lawRef.attr.lawNum;
                const suggestedLawTitle = this.located.lawRef.attr.suggestedLawTitle;
                const { fqPrefixFragments, skipSameCount } = this.located;
                const textFragments: string[] = fqPrefixFragments
                    .slice(0, Math.max(0, fqPrefixFragments.length - skipSameCount))
                    .filter(f => f.attr.targetType !== "Law")
                    .map(f => f.attr.name);
                const lastPrefixFragment = this.located.fqPrefixFragments.findLast(f => !sentencePartTargetTypes.has(f.attr.targetType)) ?? null;
                let currentPath: string | null = (
                    lastPrefixFragment
                        ? (lastPrefixFragment.attr.targetPath ?? null)
                        : ""
                );
                for (const [i, fragment] of this.pointer.fragments().entries()) {
                    fragment.attr.targetScope = "external";
                    fragment.attr.targetLawNum = lawNum;
                    if (suggestedLawTitle !== undefined) fragment.attr.targetSuggestedLawTitle = suggestedLawTitle;
                    const resolvedFragment = (
                        (i < skipSameCount)
                            ? (fqPrefixFragments[fqPrefixFragments.length - skipSameCount + i] as ____PF | undefined) ?? fragment
                            : fragment
                    );
                    if (resolvedFragment.attr.targetType !== "Law") textFragments.push(resolvedFragment.attr.name);
                    fragment.attr.targetTextFragments = JSON.stringify(textFragments);
                    if (i < this.located.skipSameCount) {
                        const fqFragment = this.located.fqPrefixFragments[this.located.fqPrefixFragments.length - this.located.skipSameCount + i] as ____PF | undefined;
                        currentPath = (
                            (fragment.attr.targetType === "Law")
                                ? ""
                                : (fqFragment?.attr.targetPath ?? null)
                        );
                        if (currentPath !== null) fragment.attr.targetPath = currentPath;
                    } else if (fragment.attr.relPos !== "EACH") {
                        if (sentencePartTargetTypes.has(fragment.attr.targetType)) {
                            continue;
                        }
                        if (fragment.attr.targetType === "Law") {
                            currentPath = "";
                            fragment.attr.targetPath = currentPath;
                            continue;
                        }
                        if (currentPath === null) continue;
                        const tag = externalPathTagOf(fragment, currentPath);
                        if (tag === null) {
                            currentPath = null;
                            continue;
                        }
                        currentPath = `${currentPath}${currentPath === "" ? "" : "/"}${tag}${fragment.attr.num ? ("=" + fragment.attr.num) : "[1]"}`;
                        fragment.attr.targetPath = currentPath;
                    }
                }
            } else { throw assertNever(this.located); }
        }
    }

    /**
     * Whether the LawRef refers to the law itself
     * (e.g. "国民健康保険法施行令（以下「施行令」という。）" in 国民健康保険法施行令; see processLawTitleAlias).
     * The references to the law itself are located in the law itself, in the same way as "この政令第二条".
     */
    private isOwnLaw(lawRef: ____LawRef): boolean {
        const ownLawNum = ownLawOf(this.sentenceEnvsStruct.rootContainer.el).lawNum;
        return ownLawNum !== null && lawRef.attr.lawNum === ownLawNum;
    }

    /**
     * Locate the fragments in the law itself from the root of the law, in the same way as "この政令第二条"
     * (in the document order, so that the main provision is found before the supplementary provisions).
     * e.g. "施行令第二十九条の十八第一項", "塩事業法（平成八年法律第三十九号）附則第二十五条" in the law itself
     */
    private locateInOwnLaw(fragments: ____PF[]): InternalLocatedInfo | null {
        const headContainers = locateContainersFromParent(this.sentenceEnvsStruct.rootContainer, fragments[0]);
        if (headContainers.length === 0) {
            // console.warn(`Not located ${this.pointer.text()}`);
            return null;
        }
        return {
            type: "internal",
            fragments: locateContainersForFragments(headContainers, fragments),
        };
    }

    private locateReferred(referredEnv: PointerEnv, options: Required<LocateOptions>): LocatedInfo | null {
        if (referredEnv === this || referredEnv._locating) return null;
        referredEnv.locate(options);
        return referredEnv.located;
    }

    public getLocated(options: Required<LocateOptions>): LocatedInfo | null {
        const {
            force,
            declarations,
            lawRefByDeclarationID,
        } = options;

        const linealAscendant = this.sentenceEnv.linealAscendantOfEL(this.pointer);
        const pointerRange = linealAscendant && linealAscendant[linealAscendant.length - 2];
        const pointerRanges = linealAscendant && pointerRange && pointerRange.children.indexOf(this.pointer) === 0 && linealAscendant[linealAscendant.length - 3];
        const parentEL = linealAscendant && pointerRanges && pointerRanges.children.indexOf(pointerRange) === 0 && linealAscendant[linealAscendant.length - 4];

        let prependedLawRef: ____LawRef | null = null;
        if (parentEL) {
            for (let i = parentEL.children.indexOf(pointerRanges) - 1; 0 <= i; i--) {
                const prevEL = parentEL.children[i];
                if (prevEL instanceof __Parentheses) {
                    continue;
                } else if (typeof prevEL !== "string") {
                    prependedLawRef = resolveLawRefFromEL(prevEL, {
                        force,
                        declarations,
                        lawRefByDeclarationID,
                    }, this.sentenceEnvsStruct);
                }
                break;
            }
        }

        // e.g. "施行令第二十九条の十八第一項" in 国民健康保険法施行令, where "施行令" refers to the law itself.
        // The PointerRanges is located from the root of the law like "この政令第二条" (see locateInOwnLaw),
        // not from the closest container. ("別表第一" is searched in the whole law in the same way as without the law.)
        const isPrependedOwnLaw = prependedLawRef !== null && this.isOwnLaw(prependedLawRef);
        if (isPrependedOwnLaw) prependedLawRef = null;

        const fragments = this.pointer.fragments();

        if ((fragments[0].attr.relPos === RelPos.SAME)) {
            // e.g.: "同条"

            const currentTextRange = this.sentenceEnv.textRageOfEL(this.pointer);
            const sameTargetType = fragments[0].attr.targetType;
            const { targetLawKind } = fragments[0].attr;
            const processPointerLike = (pointerLike: PointerLike) => {
                if (pointerLike instanceof PointerEnv) {
                    if (pointerLike === this) return null;
                    if (sameTargetType !== "Law" && pointerLike.pointer.fragments().some(f => f.attr.targetType === sameTargetType)) {
                        return pointerLike;
                    }
                } else if (Array.isArray(pointerLike) || pointerLike instanceof ____LawRef) {
                    const lawRef = Array.isArray(pointerLike) ? pointerLike[1] : pointerLike;
                    if (sameTargetType === "Law" && (!targetLawKind || isReferredByLawKindWord(targetLawKind, writtenLawNameOf(pointerLike), lawRef.attr.lawNum))) {
                        return pointerLike;
                    }
                } else { throw assertNever(pointerLike); }
                return null;
            };

            const findReferredPointerLike = () => {
                if (currentTextRange) {
                    for (const { pointerLike, textRange } of this.sentenceEnv.pointerLikes.toReversed()) {
                        if (!textRange || textRange[1] <= currentTextRange[0]) {
                            const found = processPointerLike(pointerLike);
                            if (found) return found;
                        }
                    }
                }
                const sentenceEnvs = this.sentenceEnv.container.allSentenceEnvs.slice(this.sentenceEnv.container.sentenceRange[0], this.sentenceEnv.index);
                for (const sentenceEnv of sentenceEnvs.toReversed()) {
                    for (const { pointerLike } of sentenceEnv.pointerLikes.toReversed()) {
                        const found = processPointerLike(pointerLike);
                        if (found) return found;
                    }
                }
                return null;
            };

            const referredPointerLike = findReferredPointerLike();

            if (!referredPointerLike) {
                // console.warn(`No seriesPrev and namingParent for ${this.pointer.text()}`);
                return null;
            }

            if (referredPointerLike instanceof PointerEnv) {
                const referredEnv = referredPointerLike;
                const prev = this.locateReferred(referredEnv, options);
                if (!prev) {
                    // console.warn(`Not located ${this.seriesPrev.pointer.text()}`);
                    return null;
                } else if (prev.type === "external") {

                    const prevFragments = referredEnv.pointer.fragments();

                    const fqPrefixCandidate = [
                        ...prev.fqPrefixFragments,
                        ...prevFragments.slice(prev.skipSameCount),
                    ];

                    const skipSameCount = 1;
                    const fqDupIndex = fqPrefixCandidate.findIndex(f => f.attr.targetType === fragments[0].attr.targetType);
                    const fqPrefixFragments = (fqDupIndex < 0) ? fqPrefixCandidate : fqPrefixCandidate.slice(0, fqDupIndex + skipSameCount);
                    return {
                        type: "external",
                        lawRef: prev.lawRef,
                        fqPrefixFragments,
                        skipSameCount,
                    };
                } else if (prev.type === "internal") {
                    const container = (
                        prev.fragments.slice().reverse()
                            .find(f => f.containers.length > 0)
                            ?.containers.slice(-1)[0]
                            ?.thisOrClosest(c => c.el.tag === fragments[0].attr.targetType)
                    ) ?? null;
                    if (!container) {
                        // console.warn(`Not located ${this.pointer.text()}`);
                        return null;
                    }
                    return {
                        type: "internal",
                        fragments: locateContainersForFragments([container], fragments),
                    };
                }
                else { throw assertNever(prev); }

            } else if (Array.isArray(referredPointerLike) || referredPointerLike instanceof ____LawRef) {
                const lawRef = Array.isArray(referredPointerLike) ? referredPointerLike[1] : referredPointerLike;

                if (this.isOwnLaw(lawRef)) {
                    // e.g. "同令第二条" referring to "地方自治法施行令" in 地方自治法施行令, located like "この政令第二条"
                    return {
                        type: "internal",
                        fragments: locateContainersForFragments([this.sentenceEnvsStruct.rootContainer], fragments),
                    };
                }

                return {
                    type: "external",
                    lawRef,
                    fqPrefixFragments: [],
                    skipSameCount: 1,
                };

            } else { throw assertNever(referredPointerLike); }


        } else if (fragments[0].attr.relPos === RelPos.HERE) {
            // e.g.: "この条"

            const scopeContainer = this.sentenceEnv.container
                .thisOrClosest(c => c.el.tag === fragments[0].attr.targetType);

            if (!scopeContainer) {
                // console.warn(`Not located ${this.pointer.text()}`);
                return null;
            }

            return {
                type: "internal",
                fragments: locateContainersForFragments([scopeContainer], fragments),
            };

        } else if (fragments[0].attr.relPos === RelPos.PREV) {
            // e.g.: "前条", "前二号", "前各号"

            const scopeContainer = this.sentenceEnv.container
                .thisOrClosest(c => c.el.tag === fragments[0].attr.targetType);

            if (!scopeContainer) {
                // console.warn(`Not located ${this.pointer.text()}`);
                return null;
            }

            let count = fragments[0].attr.count === "all" ? Number.MAX_SAFE_INTEGER : Number(fragments[0].attr.count);
            if (count > 0) {
                // e.g.: "前二号", "前各号"

                const containers: Container[] = [];
                for (const prevContainer of scopeContainer.prevAll(c => c.el.tag === fragments[0].attr.targetType)) {
                    containers.unshift(prevContainer);
                    count--;
                    if (count <= 0) break;
                }

                if (containers.length <= 0) {
                    // console.warn(`Not located ${this.pointer.text()}`);
                    return null;
                }

                return {
                    type: "internal",
                    fragments: locateContainersForFragments(containers, fragments),
                };

            } else {
                // e.g.: "前条"

                const container = (
                    (getContainerType(fragments[0].attr.targetType) === ContainerType.ARTICLES)
                        ? scopeContainer.prev(c => c.el.tag === fragments[0].attr.targetType)
                        : scopeContainer.prevSub(c => c.el.tag === fragments[0].attr.targetType)
                );

                if (!container) {
                    // console.warn(`Not located ${this.pointer.text()}`);
                    return null;
                }

                return {
                    type: "internal",
                    fragments: locateContainersForFragments([container], fragments),
                };
            }

        } else if (fragments[0].attr.relPos === RelPos.NEXT) {
            // e.g.: "次条"

            const scopeContainer = this.sentenceEnv.container
                .thisOrClosest(c => c.el.tag === fragments[0].attr.targetType);
            if (!scopeContainer) {
                // console.warn(`Not located ${this.pointer.text()}`);
                return null;
            }

            let count = fragments[0].attr.count === "all" ? Number.MAX_SAFE_INTEGER : Number(fragments[0].attr.count);
            if (count > 0) {
                const containers: Container[] = [];
                for (const nextContainer of scopeContainer.nextAll(c => c.el.tag === fragments[0].attr.targetType)) {
                    containers.push(nextContainer);
                    count--;
                    if (count <= 0) break;
                }

                if (containers.length <= 0) {
                    // console.warn(`Not located ${this.pointer.text()}`);
                    return null;
                }

                return {
                    type: "internal",
                    fragments: locateContainersForFragments(containers, fragments),
                };

            } else {
                const container = (
                    (getContainerType(fragments[0].attr.targetType) === ContainerType.ARTICLES)
                        ? scopeContainer.next(c => c.el.tag === fragments[0].attr.targetType)
                        : scopeContainer.nextSub(c => c.el.tag === fragments[0].attr.targetType)
                );

                if (!container) {
                    // console.warn(`Not located ${this.pointer.text()}`);
                    return null;
                }

                return {
                    type: "internal",
                    fragments: locateContainersForFragments([container], fragments),
                };
            }

        } else if (fragments[0].attr.relPos === RelPos.NAMED) {
            // e.g.: "第二条", "第二項"

            if (getContainerType(fragments[0].attr.targetType) === ContainerType.TOPLEVEL) {
                // e.g.: "附則"

                if (prependedLawRef) {
                    // e.g. "電波法附則"
                    return {
                        type: "external",
                        lawRef: prependedLawRef,
                        fqPrefixFragments: [],
                        skipSameCount: 0,
                    };

                } else if (isPrependedOwnLaw) {
                    // e.g. "塩事業法（平成八年法律第三十九号）附則第二十五条" in 塩事業法
                    return this.locateInOwnLaw(fragments);

                } else {
                    // e.g. "附則"

                    const func = (c: Container) => {
                        if (c.el.tag !== fragments[0].attr.targetType) return false;
                        const titleEl = c.el.children.find(el =>
                            el instanceof EL && (el.tag === `${c.el.tag}Title` || el.tag === `${c.el.tag}Label`)) as EL | undefined;
                        return (new RegExp(`^${fragments[0].attr.name}(?:[(（]|\\s|$)`)).exec(titleEl?.text() ?? "") !== null;
                    };
                    const container = (
                        this.sentenceEnv.container.findAncestorChildren(func)
                        ?? this.sentenceEnv.container.findAncestorChildrenSub(func)
                    );

                    if (!container) {
                        // console.warn(`Not located ${this.pointer.text()}`);
                        return null;
                    }

                    return {
                        type: "internal",
                        fragments: locateContainersForFragments([container], fragments),
                    };

                }

            } else if (fragments[0].attr.targetType === "APPDX") {
                // e.g.: "別表第二"

                if (prependedLawRef) {
                    // e.g. "電波法別表第一"
                    return {
                        type: "external",
                        lawRef: prependedLawRef,
                        fqPrefixFragments: [],
                        skipSameCount: 0,
                    };

                } else {
                    // e.g. "別表第一"

                    const el = this.appdxPointers.find(p => p.pointerText === fragments[0].attr.name)?.el;

                    const container = el && this.sentenceEnvsStruct.containersByEL.get(el);

                    if (!container) {
                        // console.warn(`Not located ${this.pointer.text()}`);
                        return null;
                    }

                    return {
                        type: "internal",
                        fragments: locateContainersForFragments([container], fragments),
                    };

                }

            } else if (fragments[0].attr.targetType === "SUBITEM") {
                // e.g. "イ", "（２）" in "イ（１）及び（２）"

                // Assuming no prependedLawRef

                const prev = this.namingParent && this.locateReferred(this.namingParent, options);

                if (prev) {

                    if (prev.type === "external") {

                        const prevFragments = this.namingParent?.pointer.fragments() ?? [];

                        const fqPrefixCandidate = [
                            ...prev.fqPrefixFragments,
                            ...prevFragments.slice(prev.skipSameCount),
                        ];

                        // A subitem replaces the preceding subitem written in the same form
                        // (e.g. "（２）" replaces "（１）" in "第一号イ（１）及び（２）", "ロ" replaces "イ" in "第一号イ（１）及びロ").
                        const form = subitemNameFormOf(fragments[0].attr.name);
                        const fqDupIndex = fqPrefixCandidate.findLastIndex(f => f.attr.targetType === fragments[0].attr.targetType && subitemNameFormOf(f.attr.name) === form);
                        const fqPrefixFragments = (fqDupIndex < 0) ? fqPrefixCandidate : fqPrefixCandidate.slice(0, fqDupIndex);
                        return {
                            type: "external",
                            lawRef: prev.lawRef,
                            fqPrefixFragments,
                            skipSameCount: 0,
                        };

                    } else if (prev.type === "internal") {
                        const scopeContainer = (
                            prev.fragments.slice().reverse()
                                .find(f => f.containers.length > 0)
                                ?.containers.slice(-1)[0]
                        ) ?? null;

                        const func = (c: Container) => c.name === fragments[0].attr.name;
                        const container = scopeContainer && (
                            scopeContainer.children.find(func)
                            ?? scopeContainer.findAncestorChildren(func)
                            ?? scopeContainer.findAncestorChildrenSub(func)
                            ?? null
                        );

                        if (!container) {
                            // console.warn(`Not located ${this.pointer.text()}`);
                            return null;
                        }
                        return {
                            type: "internal",
                            fragments: locateContainersForFragments([container], fragments),
                        };
                    }
                    else { throw assertNever(prev); }

                } else {
                    const scopeContainer = this.sentenceEnv.container;

                    const func = (c: Container) => c.name === fragments[0].attr.name;
                    const container = (
                        scopeContainer.children.find(func)
                        ?? scopeContainer.findAncestorChildren(func)
                        ?? scopeContainer.findAncestorChildrenSub(func)
                        ?? null
                    );

                    if (!container) {
                        // console.warn(`Not located ${this.pointer.text()}`);
                        return null;
                    }
                    return {
                        type: "internal",
                        fragments: locateContainersForFragments([container], fragments),
                    };

                }

            } else {

                if (prependedLawRef) {
                    // e.g. "行政手続法第二条"
                    return {
                        type: "external",
                        lawRef: prependedLawRef,
                        fqPrefixFragments: [],
                        skipSameCount: 0,
                    };

                } else if (isPrependedOwnLaw) {
                    // e.g. "施行令第二十九条の十八第一項"
                    return this.locateInOwnLaw(fragments);

                } else {
                    // e.g. "第二条"

                    const prev = this.namingParent && this.locateReferred(this.namingParent, options);

                    if (prev?.type === "external") {
                        // e.g. "行政手続法第二条" -> "第三条"

                        const prevFragments = this.namingParent?.pointer.fragments() ?? [];

                        const fqPrefixCandidate = [
                            ...prev.fqPrefixFragments,
                            ...prevFragments.slice(prev.skipSameCount),
                        ];

                        const fqDupIndex = fqPrefixCandidate.findIndex(f => f.attr.targetType === fragments[0].attr.targetType);
                        const fqPrefixFragments = (fqDupIndex < 0) ? fqPrefixCandidate : fqPrefixCandidate.slice(0, fqDupIndex);
                        return {
                            type: "external",
                            lawRef: prev.lawRef,
                            fqPrefixFragments,
                            skipSameCount: 0,
                        };

                    } else {

                        if (prev?.type === "internal") {
                            // e.g. "第二条第二項" -> "第三項"

                            const scopeContainer = (
                                prev.fragments.slice().reverse()
                                    .find(f => f.containers.length > 0)
                                    ?.containers.slice(-1)[0]
                            ) ?? null;

                            const func = (c: Container) => (
                                (c.el.tag === fragments[0].attr.targetType)
                                && ((c.num || null) === fragments[0].attr.num)
                            );
                            const container = scopeContainer && (
                                scopeContainer.children.find(func)
                                ?? scopeContainer.findAncestorChildren(func)
                                ?? scopeContainer.findAncestorChildrenSub(func)
                                ?? null
                            );

                            if (container) {
                                return {
                                    type: "internal",
                                    fragments: locateContainersForFragments([container], fragments),
                                };
                            }
                        }

                        // e.g. "第三項"

                        const scopeContainer = this.sentenceEnv.container;

                        const func = (c: Container) => (
                            (c.el.tag === fragments[0].attr.targetType)
                                && ((c.num || null) === fragments[0].attr.num)
                        );
                        const mpContainer = scopeContainer.linealAscendant()[0].children.find(c => c.el.tag === "MainProvision");
                        const container = (
                            scopeContainer.children.find(func)
                                ?? scopeContainer.findAncestorChildren(func)
                                ?? scopeContainer.findAncestorChildrenSub(func)
                                ?? mpContainer?.children.find(func)
                                ?? mpContainer?.subChildren.find(func)
                                ?? null
                        );

                        if (!container) {
                            // console.warn(`Not located ${this.pointer.text()}`);
                            return null;
                        }
                        return {
                            type: "internal",
                            fragments: locateContainersForFragments([container], fragments),
                        };
                    }

                }
            }

        } else if (fragments[0].attr.relPos === RelPos.EACH) {
            // e.g.: "各号"

            // console.warn(`Not located ${this.pointer.text()}`);
            return null;
        }
        else { throw assertNever(fragments[0].attr.relPos); }
    }
}


const locateContainersFromParent = (parentContainer: Container, fragment: ____PF) => {
    if (fragment.attr.relPos === RelPos.EACH) {
        return [
            ...parentContainer.findAll((
                c =>
                    (
                        (fragment.attr.relPos === RelPos.EACH)
                    && (c.el.tag === fragment.attr.targetType)
                    )
            )),
        ];
    } else {
        const subitemTag = (fragment.attr.targetType === "SUBITEM") ? nextParagraphItemTagOf(parentContainer.el.tag) : null;
        const container = parentContainer.find((
            c =>
                (
                    (
                        (c.el.tag === fragment.attr.targetType)
                    || (
                        (fragment.attr.targetType === "SUBITEM")
                        && (
                            (subitemTag !== null)
                                ? (c.el.tag === subitemTag)
                                : (/^Subitem\d+$/.exec(c.el.tag) !== null)
                        )
                    )
                    )
                && ((c.num ?? null) === (fragment.attr.num ?? null))
                )
            // || (
            //     (fragment.attr.targetType === "PROVISO")
            //     && (c.el.tag === "Sentence")
            //     && (c.el.attr.Function === "proviso")
            // )
        ));
        return container ? [container] : [];
    }
};


const locateContainersForFragments = (
    headFragmentContainers: Container[],
    fragments: ____PF[],
): {
    fragment: ____PF,
    containers: Container[],
}[] => {
    const locatedContainersForFragments: {
        fragment: ____PF,
        containers: Container[],
    }[] = [];

    if (fragments.length === 1) {
        locatedContainersForFragments.push({ fragment: fragments[0], containers: headFragmentContainers });

    } else {
        let parentContainer = headFragmentContainers[headFragmentContainers.length - 1];
        locatedContainersForFragments.push({ fragment: fragments[0], containers: [parentContainer] });

        for (const fragment of fragments.slice(1)) {
            const containers = locateContainersFromParent(parentContainer, fragment);

            if (containers.length > 0) {
                locatedContainersForFragments.push({ fragment, containers });
                parentContainer = containers[0]; // containers can be an Array only for the last fragment
            } else {
                break;
            }
        }
    }

    return locatedContainersForFragments;

};
