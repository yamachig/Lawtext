import React, { useCallback, useMemo, useState } from "react";
import { useLocation } from "react-router-dom";
import { styled, createGlobalStyle } from "styled-components";
import { HTMLLaw } from "lawtext/dist/src/renderer/rules/law.js";
import type { LawtextAppPageStateStruct, OrigSetLawtextAppPageState } from "../LawtextAppPageState.ts";
import type { LawData } from "../../lawdata/common.ts";
import type { HTMLOptions } from "lawtext/dist/src/renderer/common/html.js";
import { htmlCSS } from "lawtext/dist/src/renderer/rules/htmlCSS.js";
import type { LawViewOptions } from "./common.tsx";
import { WrapLawComponent } from "./LawWrapper.tsx";
import useAfterMountTasks from "./useAfterMountTask.tsx";
import ControlGlobalStyle from "./controls/ControlGlobalStyle.tsx";
import { parse as parsePath } from "lawtext/dist/src/path/v1/parse.js";
import type { PathFragment } from "lawtext/dist/src/path/v1/common.js";
import { locate as locatePath } from "lawtext/dist/src/path/v1/locate.js";
import { restoreScrollTopFromHistory, scrollToLawAnchor } from "../../actions/scroll.ts";
import { HTMLParagraphItemMenuCSS } from "./controls/WrapHTMLParagraphItem.tsx";
import { HTMLToplevelAndArticlesMenuCSS } from "./controls/WrapHTMLToplevelAndArticles.tsx";
import { HTMLAmendSupplProvisionsCSS } from "./controls/WrapHTMLAmendSupplProvisions.tsx";
import { PeekViewGroupProvider } from "./controls/PeekView.tsx";


const GlobalStyle = createGlobalStyle`

div.paragraph-item-decoration-left-border {
    @media (max-width: 767.98px) {
        margin-left: -0.7em;
    }
}
`;

const LawViewDiv = styled.div`
    padding: 2rem 3rem 10rem 3rem;
    @media (max-width: 767.98px) {
        padding: 4rem 1.5rem 10rem 1.5rem;
    }
`;

export const LawView: React.FC<LawtextAppPageStateStruct> = props => {
    const { origState, origSetState } = props;

    const onError = useCallback((error: Error) => {
        origSetState(prev => ({ ...prev, hasError: true, errors: [...prev.errors, error] }));
    }, [origSetState]);

    const MemoLawDataComponent = React.useMemo(() => React.memo(LawDataComponent), []);

    const { key: locationKey } = useLocation();
    const [scrolledLocationKey, setScrolledLocationKey] = useState<string | null>(null);
    React.useEffect(() => {
        if (scrolledLocationKey !== locationKey && origState.navigatedPath === props.path.trim()) {
            if (origState.law && !restoreScrollTopFromHistory()) {

                let restPath: PathFragment[] | null = null;

                {
                    const m = /^v1:(.+)$/.exec(origState.navigatedPath);
                    if (m) {
                        const parsedPath = parsePath(m[1]);
                        if (parsedPath.ok && parsedPath.value.length > 1 && parsedPath.value[0].type === "LAW") {
                            restPath = parsedPath.value.slice(1);
                        }
                    } else {
                        const m = /^.+?\/(.+)$/.exec(origState.navigatedPath);
                        if (m) {
                            const parsedPath = parsePath(m[1]);
                            if (parsedPath.ok && parsedPath.value.length >= 1) {
                                restPath = parsedPath.value;
                            }
                        }
                    }
                }

                if (restPath){
                    const located = locatePath(origState.law.analysis.rootContainer, restPath, []);
                    if (located.ok) {
                        scrollToLawAnchor(located.value.container.el.id.toString());
                    } else {
                        console.error(located);
                        if (located.partialValue){
                            scrollToLawAnchor(located.partialValue.container.el.id.toString());
                        }
                    }
                }
            }
            setScrolledLocationKey(locationKey);
        }
    }, [scrolledLocationKey, locationKey, origState.navigatedPath, props.path, origState.law]);

    const firstPart = props.origState.navigatedPath.split("/")[0];

    return (
        <LawViewDiv>
            <style>
                {htmlCSS}
            </style>
            <GlobalStyle />
            <ControlGlobalStyle/>
            <HTMLParagraphItemMenuCSS/>
            <HTMLToplevelAndArticlesMenuCSS/>
            <HTMLAmendSupplProvisionsCSS/>
            {origState.hasError && <LawViewError {...props} />}
            {origState.law &&
            // (origState.navigatedPath === props.path) &&
                <MemoLawDataComponent lawData={origState.law} onError={onError} origSetState={origSetState} firstPart={firstPart} />
            }
        </LawViewDiv>
    );
};

const LawViewErrorDiv = styled.div`
`;

const LawViewError: React.FC<LawtextAppPageStateStruct> = props => {
    const { origState } = props;
    return (
        <LawViewErrorDiv className="alert alert-danger">
            レンダリング時に{origState.errors.length}個のエラーが発生しました
        </LawViewErrorDiv>
    );
};

const LawDataComponent: React.FC<{
    lawData: LawData,
    onError: (error: Error) => unknown,
    origSetState: OrigSetLawtextAppPageState,
    firstPart: string,
}> = props => {
    const { lawData, onError, origSetState, firstPart } = props;

    const { addAfterMountTask } = useAfterMountTasks(origSetState);

    const options: LawViewOptions = useMemo(() => ({
        onError,
        lawData,
        addAfterMountTask,
        firstPart,
    }), [onError, lawData, addAfterMountTask, firstPart]);

    const htmlOptions: HTMLOptions = {
        WrapComponent: WrapLawComponent,
        renderControlEL: true,
        options,
    };

    return (
        <PeekViewGroupProvider>
            <HTMLLaw
                el={lawData.el}
                indent={0}
                {...{ htmlOptions }}
            />
        </PeekViewGroupProvider>
    );
};
