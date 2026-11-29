import React from "react";
import * as std from "../../law/std/index.ts";
import { assertNever } from "../../util/index.ts";
import type { HTMLComponentProps } from "../common/html.tsx";
import { elProps, wrapHTMLComponent } from "../common/html.tsx";
import { DOCXSentenceChildrenRun, HTMLSentenceChildrenRun } from "./sentenceChildrenRun.tsx";
import type { DOCXComponentProps } from "../common/docx/component.tsx";
import { wrapDOCXComponent } from "../common/docx/component.tsx";
import { w } from "../common/docx/tags.ts";
import { DOCXArticleGroup, HTMLArticleGroup } from "./articleGroup.tsx";
import { sentenceChildrenToString } from "../../parser/cst/rules/$sentenceChildren.ts";
import { DOCXAppdxItem, HTMLAppdxItem } from "./appdxItem.tsx";
import { DOCXParagraphItem, HTMLParagraphItem } from "./paragraphItem.tsx";
import { DOCXTOC, HTMLTOC } from "./toc.tsx";
import EmptyParagraph from "../common/docx/EmptyParagraph.tsx";
import { withKey } from "../common/index.tsx";


export interface EnactStatementProps {
    el: std.EnactStatement,
    indent: number,
}

export const HTMLEnactStatementCSS = /*css*/`
.enact-statement {
    clear: both;
}
`;

export const HTMLEnactStatement = wrapHTMLComponent("HTMLEnactStatement", ((props: HTMLComponentProps & EnactStatementProps) => {

    const { el, htmlOptions, indent } = props;

    return (
        <div className={`enact-statement indent-${indent}`} {...elProps(el, htmlOptions)}>
            <HTMLSentenceChildrenRun els={el.children} {...{ htmlOptions }} />
        </div>
    );
}));

export const DOCXEnactStatement = wrapDOCXComponent("DOCXEnactStatement", ((props: DOCXComponentProps & EnactStatementProps) => {

    const { el, docxOptions, indent } = props;

    return (
        <w.p>
            <w.pPr>
                <w.pStyle w:val={`Indent${indent}`}/>
            </w.pPr>
            <DOCXSentenceChildrenRun els={el.children} {...{ docxOptions }} />
        </w.p>
    );
}));
export interface PreambleProps {
    el: std.Preamble,
    indent: number,
}

export const HTMLPreambleCSS = /*css*/`
.preamble {
    clear: both;
}
`;

export const HTMLPreamble = wrapHTMLComponent("HTMLPreamble", ((props: HTMLComponentProps & PreambleProps) => {

    const { el, htmlOptions, indent } = props;

    const blocks: React.JSX.Element[] = [];

    for (const child of el.children) {
        if (
            std.isParagraph(child)
        ) {
            blocks.push(<HTMLParagraphItem el={child} indent={indent} {...{ htmlOptions }} />);

        }
        else { assertNever(child); }
    }

    return (
        <div className={"preamble"} {...elProps(el, htmlOptions)}>
            {withKey(blocks)}
        </div>
    );
}));

export const DOCXPreamble = wrapDOCXComponent("DOCXPreamble", ((props: DOCXComponentProps & PreambleProps) => {

    const { el, docxOptions, indent } = props;

    const blocks: React.JSX.Element[] = [];

    for (const child of el.children) {
        if (
            std.isParagraph(child)
        ) {
            blocks.push(<DOCXParagraphItem el={child} indent={indent} {...{ docxOptions }} />);

        }
        else { assertNever(child); }
    }

    return (<>
        {withKey(blocks)}
    </>);
}));

export const isAmendSupplProvision = (el: std.SupplProvision): boolean => {
    return Boolean(el.attr.AmendLawNum);
};

export const withoutAmendSupplProvisions = (law: std.Law): std.Law => {
    const lawBody = law.children.find(std.isLawBody);
    if (!lawBody) return law;
    const filteredChildren = lawBody.children.filter(c => !(std.isSupplProvision(c) && isAmendSupplProvision(c)));
    if (filteredChildren.length === lawBody.children.length) return law;
    const newLawBody = std.newStdEL("LawBody", lawBody.attr, filteredChildren);
    return std.newStdEL(
        "Law",
        law.attr,
        law.children.map(c => c === lawBody ? newLawBody : c),
    );
};

export const getAmendSupplProvisionGroups = (lawBodyChildren: std.LawBody["children"]): Map<std.SupplProvision, std.SupplProvision[]> => {
    const groups = new Map<std.SupplProvision, std.SupplProvision[]>();
    let currentGroup: std.SupplProvision[] | null = null;
    for (const child of lawBodyChildren) {
        if (std.isSupplProvision(child) && isAmendSupplProvision(child)) {
            if (currentGroup) {
                currentGroup.push(child);
            } else {
                currentGroup = [child];
                groups.set(child, currentGroup);
            }
        } else {
            currentGroup = null;
        }
    }
    return groups;
};

export interface AmendSupplProvisionsProps {
    els: std.SupplProvision[],
    indent: number,
}

export const HTMLAmendSupplProvisions = wrapHTMLComponent("HTMLAmendSupplProvisions", ((props: HTMLComponentProps & AmendSupplProvisionsProps) => {

    const { els, htmlOptions, indent } = props;

    const blocks: React.JSX.Element[] = [];

    for (const el of els) {
        if (blocks.length > 0) blocks.push(<div className="empty"><br/></div>);
        blocks.push(<HTMLArticleGroup el={el} indent={indent} {...{ htmlOptions }} />);
    }

    return (<>
        {withKey(blocks)}
    </>);
}));

export interface LawProps {
    el: std.Law,
    indent: number,
}

export const HTMLLawCSS = /*css*/`
.law-title {
    font-weight: bold;
}

.law-num {
    font-weight: bold;
}
`;

export const HTMLLaw = wrapHTMLComponent("HTMLLaw", ((props: HTMLComponentProps & LawProps) => {

    const { el, htmlOptions, indent } = props;

    const blocks: React.JSX.Element[] = [];

    const LawTitle = el.children.find(std.isLawBody)?.children.find(std.isLawTitle);
    const LawNum = el.children.find(std.isLawNum);

    if (LawTitle) {
        blocks.push((
            <div className={`law-title indent-${indent}`} {...elProps(LawTitle, htmlOptions)}>
                <HTMLSentenceChildrenRun els={LawTitle.children} {...{ htmlOptions }} />
            </div>
        ));
    }

    if (LawNum) {
        const LawNumString = sentenceChildrenToString(LawNum.children);
        const LawNumChildren = [...LawNum.children];
        if (!/^[(（]/.test(LawNumString)) LawNumChildren.unshift("（");
        if (!/[)）]$/.test(LawNumString)) LawNumChildren.push("）");
        blocks.push((
            <div className={`law-num indent-${indent}`} {...elProps(LawNum, htmlOptions)}>
                <HTMLSentenceChildrenRun els={LawNumChildren} {...{ htmlOptions }} />
            </div>
        ));
    }

    const bodyBlocks: React.JSX.Element[] = [];

    const lawBodyChildren = el.children.find(std.isLawBody)?.children ?? [];
    const amendSupplProvisionGroups = getAmendSupplProvisionGroups(lawBodyChildren);

    for (const child of lawBodyChildren) {
        if (
            std.isLawTitle(child)
        ) {
            continue;

        } else if (std.isTOC(child)) {
            if (bodyBlocks.length > 0) bodyBlocks.push(<div className="empty"><br/></div>);
            bodyBlocks.push(<HTMLTOC el={child} indent={indent} {...{ htmlOptions }} />);

        } else if (std.isSupplProvision(child) && isAmendSupplProvision(child)) {
            const group = amendSupplProvisionGroups.get(child);
            if (!group) continue;
            if (bodyBlocks.length > 0) bodyBlocks.push(<div className="empty"><br/></div>);
            bodyBlocks.push(<HTMLAmendSupplProvisions els={group} indent={indent} {...{ htmlOptions }} />);

        } else if (std.isMainProvision(child) || std.isSupplProvision(child)) {
            if (bodyBlocks.length > 0) bodyBlocks.push(<div className="empty"><br/></div>);
            bodyBlocks.push(<HTMLArticleGroup el={child} indent={indent} {...{ htmlOptions }} />);

        } else if (std.isAppdxItem(child)) {
            if (bodyBlocks.length > 0) bodyBlocks.push(<div className="empty"><br/></div>);
            bodyBlocks.push(<HTMLAppdxItem el={child} indent={indent} {...{ htmlOptions }} />);

        } else if (std.isEnactStatement(child)) {
            if (bodyBlocks.length > 0) bodyBlocks.push(<div className="empty"><br/></div>);
            bodyBlocks.push(<HTMLEnactStatement el={child} indent={indent} {...{ htmlOptions }} />);

        } else if (std.isPreamble(child)) {
            if (bodyBlocks.length > 0) bodyBlocks.push(<div className="empty"><br/></div>);
            bodyBlocks.push(<HTMLPreamble el={child} indent={indent} {...{ htmlOptions }} />);

        }
        else { assertNever(child); }
    }

    if (bodyBlocks.length > 0) {
        if (blocks.length > 0) blocks.push(<div className="empty"><br/></div>);
        blocks.push((
            <div className={"law-body"}>
                {withKey(bodyBlocks)}
            </div>
        ));
    }

    return (
        <div className={"law"} {...elProps(el, htmlOptions)}>
            {withKey(blocks)}
        </div>
    );
}));

export const DOCXLaw = wrapDOCXComponent("DOCXLaw", ((props: DOCXComponentProps & LawProps) => {

    const { el, docxOptions, indent } = props;

    const blocks: React.JSX.Element[] = [];

    const LawTitle = el.children.find(std.isLawBody)?.children.find(std.isLawTitle);
    const LawNum = el.children.find(std.isLawNum);

    if (LawTitle) {
        blocks.push((
            <w.p>
                <w.pPr>
                    <w.pStyle w:val={`Indent${indent}`}/>
                </w.pPr>
                <DOCXSentenceChildrenRun els={LawTitle.children} emphasis={true} {...{ docxOptions }} />
            </w.p>
        ));
    }

    if (LawNum) {
        const LawNumString = sentenceChildrenToString(LawNum.children);
        const LawNumChildren = [...LawNum.children];
        if (!/^[(（]/.test(LawNumString)) LawNumChildren.unshift("（");
        if (!/[)）]$/.test(LawNumString)) LawNumChildren.push("）");
        blocks.push((
            <w.p>
                <w.pPr>
                    <w.pStyle w:val={`Indent${indent}`}/>
                </w.pPr>
                <DOCXSentenceChildrenRun els={LawNumChildren} emphasis={true} {...{ docxOptions }} />
            </w.p>
        ));
    }

    for (const child of el.children.find(std.isLawBody)?.children ?? []) {
        if (
            std.isLawTitle(child)
        ) {
            continue;

        } else if (std.isTOC(child)) {
            if (blocks.length > 0) blocks.push(<EmptyParagraph/>);
            blocks.push(<DOCXTOC el={child} indent={indent} {...{ docxOptions }} />);

        } else if (std.isMainProvision(child) || std.isSupplProvision(child)) {
            if (blocks.length > 0) blocks.push(<EmptyParagraph/>);
            blocks.push(<DOCXArticleGroup el={child} indent={indent} {...{ docxOptions }} />);

        } else if (std.isAppdxItem(child)) {
            if (blocks.length > 0) blocks.push(<EmptyParagraph/>);
            blocks.push(<DOCXAppdxItem el={child} indent={indent} {...{ docxOptions }} />);

        } else if (std.isEnactStatement(child)) {
            if (blocks.length > 0) blocks.push(<EmptyParagraph/>);
            blocks.push(<DOCXEnactStatement el={child} indent={indent} {...{ docxOptions }} />);

        } else if (std.isPreamble(child)) {
            if (blocks.length > 0) blocks.push(<EmptyParagraph/>);
            blocks.push(<DOCXPreamble el={child} indent={indent} {...{ docxOptions }} />);

        }
        else { assertNever(child); }
    }

    return (<>
        {withKey(blocks)}
    </>);
}));
