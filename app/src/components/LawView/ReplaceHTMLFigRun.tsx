import React, { } from "react";
import { styled } from "styled-components";
import type { HTMLFigData, WrapperComponentProps } from "lawtext/dist/src/renderer/common/html.js";
import type * as std from "lawtext/dist/src/law/std/index.js";
import type { LawXMLStruct } from "lawtext/dist/src/data/loaders/common.js";
import { NotImplementedError, pictMimeTypeOf } from "lawtext/dist/src/util/index.js";
import { useObserved } from "../useObserved.tsx";
import type { LawViewOptions } from "./common.tsx";


export const ReplaceHTMLFigRun: React.FC<WrapperComponentProps> = props => {
    const { childProps } = props;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const el = (childProps as any).el as std.Fig;

    if (el.children.length > 0) {
        throw new NotImplementedError(el.outerXML());
    }

    const { lawData } = childProps.htmlOptions.options as LawViewOptions;
    const lawXMLStruct = ("lawXMLStruct" in lawData) ? lawData.lawXMLStruct : null;

    if (!lawXMLStruct) {
        return <FigPlaceholderSpan>[{el.attr.src}]</FigPlaceholderSpan>;
    }

    return <LazyFigRun {...props} lawXMLStruct={lawXMLStruct} src={el.attr.src} />;
};

export default ReplaceHTMLFigRun;

type FigDataState =
    | { status: "waiting" }
    | { status: "loaded", figData: HTMLFigData | null }
    | { status: "error", error: Error };

const LazyFigRun: React.FC<WrapperComponentProps & { lawXMLStruct: LawXMLStruct, src: string }> = props => {
    const { childProps, ChildComponent, lawXMLStruct, src } = props;

    const { observed, observedRef } = useObserved();
    const [state, setState] = React.useState<FigDataState>({ status: "waiting" });

    React.useEffect(() => {
        if (!observed) return;
        let canceled = false;
        lawXMLStruct.getPictFileOrBlobURL(src)
            .then(figData => {
                if (!canceled) setState({ status: "loaded", figData });
            })
            .catch(error => {
                console.error(error);
                if (!canceled) setState({ status: "error", error: error as Error });
            });
        return () => { canceled = true; };
    }, [observed, lawXMLStruct, src]);

    if (state.status === "waiting") {
        return (
            <FigPlaceholderSpan ref={observedRef}>
                {pictMimeTypeOf(src) === "application/pdf"
                    ? <FigIframeDummy>[{src}] <FigLoading /></FigIframeDummy>
                    : <>[{src}] <FigLoading /></>
                }
            </FigPlaceholderSpan>
        );
    } else if (state.status === "error") {
        return <FigPlaceholderSpan>[{src}]（添付ファイルを読み込めませんでした）</FigPlaceholderSpan>;
    } else if (!state.figData) {
        return <FigPlaceholderSpan>[{src}]</FigPlaceholderSpan>;
    } else if (state.figData.type.includes("pdf")) {
        return <iframe className="fig-iframe" src={state.figData.url} />;
    } else {
        const { figData } = state;
        return (
            <ChildComponent
                {...childProps}
                htmlOptions={{ ...childProps.htmlOptions, getFigData: () => figData }}
            />
        );
    }
};

const FigPlaceholderSpan = styled.span`
overflow-wrap: anywhere;
`;

const FigLoading: React.FC = () => (
    <span className="fig-loading text-muted">読み込み中...</span>
);

const FigIframeDummy = styled.div`
display: inline-block;
width: 100%;
height: 80vh;
border: 1px solid gray;
`;
