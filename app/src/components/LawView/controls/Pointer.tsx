
import React from "react";
import type { HTMLComponentProps, WrapperComponentProps } from "lawtext/dist/src/renderer/common/html.js";
import { withKey } from "lawtext/dist/src/renderer/common/index.js";
import { HTMLSentenceChildrenRun } from "lawtext/dist/src/renderer/rules/sentenceChildrenRun.js";
import type { ____Pointer } from "lawtext/dist/src/node/el/controls/index.js";
import { ____PF, sentencePartTargetTypes } from "lawtext/dist/src/node/el/controls/index.js";
import PeekView from "./PeekView.tsx";
import ContainersView from "./ContainersView.tsx";
import type { ElawsPartialLawViewProps } from "./ElawsPartialLawView.tsx";
import ElawsPartialLawView, { targetPathToElm } from "./ElawsPartialLawView.tsx";
import { HTMLAnyELs } from "lawtext/dist/src/renderer/rules/any.js";
import PeekLinkBox, { externalPeekLinkHref } from "./PeekLink.tsx";
import * as std from "lawtext/dist/src/law/std/index.js";


type ExternalTarget = Omit<ElawsPartialLawViewProps, "lawNum">;

const getExternalTarget = (fragment: ____PF): ExternalTarget | null => {
    const targetPath = fragment.attr.targetPath;
    if (targetPath === undefined) return null;
    if (!targetPathToElm(targetPath)) return null;

    const textFragments = fragment.attr.targetTextFragments ? JSON.parse(fragment.attr.targetTextFragments) as string[] : [];

    return {
        targetPath,
        textFragments,
        lawTitle: fragment.attr.targetSuggestedLawTitle,
    };
};

const isNoPeekFragment = (fragment: ____PF): boolean => {
    return sentencePartTargetTypes.has(fragment.attr.targetType);
};

const getTargetTextFragments = (fragment: ____PF): string[] | undefined => {
    return fragment.attr.targetTextFragments !== undefined
        ? JSON.parse(fragment.attr.targetTextFragments) as string[]
        : undefined;
};

const getTargetContainerIDs = (fragment: ____PF): string[] | null => {
    if (fragment.attr.targetContainerID !== undefined) {
        return [fragment.attr.targetContainerID];
    } else if (fragment.attr.targetContainerIDs !== undefined) {
        return JSON.parse(fragment.attr.targetContainerIDs) as string[];
    } else {
        return null;
    }
};

const getTargetPaths = (fragment: ____PF): string[] | null => {
    if (fragment.attr.targetPath !== undefined) {
        return [fragment.attr.targetPath];
    } else if (fragment.attr.targetPaths !== undefined) {
        return JSON.parse(fragment.attr.targetPaths) as string[];
    } else {
        return null;
    }
};

const ExternalLawView = (props: HTMLComponentProps & { lawNum: string, lawTitle?: string }) => {
    const { lawNum, lawTitle, htmlOptions } = props;
    const law = std.newStdEL("Law", {}, [
        std.newStdEL("LawNum", {}, [lawNum]),
        std.newStdEL("LawBody", {}, [...(lawTitle ? [std.newStdEL("LawTitle", {}, [lawTitle])] : [])]),
    ]);
    return <HTMLAnyELs els={[law]} indent={0} htmlOptions={htmlOptions} />;
};


export interface ____PointerProps { el: ____Pointer, wrapperProps: WrapperComponentProps }

export const Pointer = (props: HTMLComponentProps & ____PointerProps) => {
    const { el, htmlOptions, wrapperProps } = props;
    const { childProps, ChildComponent } = wrapperProps;

    const fragments = el.fragments();
    const targetScope = fragments.find(f => f.attr.targetScope)?.attr.targetScope;

    if (!targetScope) {
        return <ChildComponent {...childProps} />;
    }

    const runs: React.JSX.Element[] = [];

    if (targetScope === "external") {
        let target: ExternalTarget | null = null;
        for (const child of el.children) {
            const lawNum = (child instanceof ____PF) ? child.attr.targetLawNum : undefined;
            if (!(child instanceof ____PF) || !lawNum) {
                runs.push(<HTMLSentenceChildrenRun els={[child]} {...{ htmlOptions }} />);
                continue;
            }

            if (child.attr.targetPath !== undefined) {
                target = getExternalTarget(child);
            }

            if (isNoPeekFragment(child)) {
                runs.push(<HTMLSentenceChildrenRun els={[child]} {...{ htmlOptions }} />);
            } else if (child.attr.targetType === "Law") {
                const lawTitle = child.attr.targetSuggestedLawTitle;
                const ChildComponent: React.FC<HTMLComponentProps> = props => {
                    return (
                        <PeekLinkBox target={{ scope: "external", href: externalPeekLinkHref(lawNum, undefined) }}>
                            <ExternalLawView lawNum={lawNum} lawTitle={lawTitle} htmlOptions={props.htmlOptions} />
                        </PeekLinkBox>
                    );
                };
                runs.push(<PeekView ChildComponent={ChildComponent} sentenceChildren={child.children} {...{ htmlOptions }} />);
            } else if (target) {
                const elawsPartialLawViewProps: ElawsPartialLawViewProps = {
                    lawNum,
                    ...target,
                };
                const href = externalPeekLinkHref(lawNum, target.targetPath);
                const ChildComponent: React.FC<HTMLComponentProps> = props => {
                    return (
                        <PeekLinkBox target={{ scope: "external", href }}>
                            <ElawsPartialLawView {...elawsPartialLawViewProps} {...{ htmlOptions: props.htmlOptions }} />
                        </PeekLinkBox>
                    );
                };
                runs.push(<PeekView ChildComponent={ChildComponent} sentenceChildren={child.children} {...{ htmlOptions }} />);
            } else {
                runs.push(<HTMLSentenceChildrenRun els={[child]} {...{ htmlOptions }} />);
            }
        }
    } else {
        for (const child of el.children) {
            const containerIDs = (child instanceof ____PF) ? getTargetContainerIDs(child) : null;
            if ((child instanceof ____PF) && containerIDs && !isNoPeekFragment(child)) {
                const textFragments = getTargetTextFragments(child);
                const targetPaths = getTargetPaths(child);
                const ChildComponent: React.FC<HTMLComponentProps> = props => {
                    return <ContainersView containerIDs={containerIDs} targetPaths={targetPaths} textFragments={textFragments} {...{ htmlOptions: props.htmlOptions }} />;
                };
                runs.push(<PeekView ChildComponent={ChildComponent} sentenceChildren={child.children} {...{ htmlOptions }} />);
            } else {
                runs.push(<HTMLSentenceChildrenRun els={[child]} {...{ htmlOptions }} />);
            }
        }
    }

    return <>
        {withKey(runs)}
    </>;
};

export default Pointer;
