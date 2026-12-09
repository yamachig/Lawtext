
import React from "react";
import type { HTMLComponentProps } from "lawtext/dist/src/renderer/common/html.js";
import { HTMLSentenceChildrenRun } from "lawtext/dist/src/renderer/rules/sentenceChildrenRun.js";
import { styled } from "styled-components";
import { em } from "../common.tsx";
import type { SentenceChildEL } from "lawtext/dist/src/node/cst/inline.js";


const PeekViewSpan = styled.span`
`;

const PeekViewTextSpan = styled.span`
    border-bottom: 1px solid rgba(127, 127, 127, 0.5);
    cursor: pointer;
    transition: background-color 0.3s, border-bottom-color 0.3s;
`;

const PeekViewFloatBlockInnerSpan = styled.div`
    position: relative;
    width: 100%;
    font-size: 1rem;
    padding: 0.5em;
`;

const PeekViewArrowSpan = styled.div`
    position: absolute;
    border-style: solid;
    border-width: 0 0.5em 0.5em 0.5em;
    border-color: transparent transparent rgba(125, 125, 125) transparent;
    margin: -0.5em 0 0 0;
`;

const PeekViewWindowSpan = styled.span`
    float: right;
    width: 100%;
    padding: 0.5em;
    border-radius: 0.2em;
    border: 1px solid rgba(125, 125, 125);
    background-color: rgba(240, 240, 240);
`;

export interface PeekViewProps {
    ChildComponent: React.ComponentType<HTMLComponentProps>,
    sentenceChildren: (string | SentenceChildEL)[],
}

type OpenIDUpdater = string | null | ((prev: string | null) => string | null);

class PeekViewGroupStore {
    private openID: string | null = null;
    private listenersByID = new Map<string, Set<() => void>>();

    isOpen = (id: string) => this.openID === id;

    setOpenID = (updater: OpenIDUpdater) => {
        const prev = this.openID;
        const next = typeof updater === "function" ? updater(prev) : updater;
        if (next === prev) return;
        this.openID = next;
        if (prev !== null) this.notify(prev);
        if (next !== null) this.notify(next);
    };

    subscribe = (id: string, listener: () => void) => {
        let listeners = this.listenersByID.get(id);
        if (!listeners) {
            listeners = new Set();
            this.listenersByID.set(id, listeners);
        }
        listeners.add(listener);
        return () => {
            listeners.delete(listener);
            if (listeners.size === 0) this.listenersByID.delete(id);
        };
    };

    private notify(id: string) {
        const listeners = this.listenersByID.get(id);
        if (!listeners) return;
        for (const listener of listeners) listener();
    }
}

const PeekViewGroupContext = React.createContext<PeekViewGroupStore | null>(null);

const usePeekViewGroupStore = () => {
    const [store] = React.useState(() => new PeekViewGroupStore());
    return store;
};

export const PeekViewGroupProvider = ({ children }: { children?: React.ReactNode }) => {
    const store = usePeekViewGroupStore();
    return <PeekViewGroupContext value={store}>{children}</PeekViewGroupContext>;
};

export const PeekView = (props: HTMLComponentProps & PeekViewProps) => {
    const { ChildComponent, sentenceChildren, htmlOptions } = props;

    const id = React.useId();

    const fallbackStore = usePeekViewGroupStore();
    const parentGroup = React.use(PeekViewGroupContext) ?? fallbackStore;
    const { setOpenID } = parentGroup;
    const subscribe = React.useCallback(
        (listener: () => void) => parentGroup.subscribe(id, listener),
        [parentGroup, id],
    );
    const isOpen = React.useSyncExternalStore(subscribe, () => parentGroup.isOpen(id));

    const refText = React.useRef<HTMLSpanElement>(null);
    const refWindow = React.useRef<HTMLSpanElement>(null);

    const [arrowLeft, setArrowLeft] = React.useState("");

    const updateSize = React.useCallback(() => {
        if (!refText.current || !refWindow.current) return;

        const textOffset = refText.current.getBoundingClientRect();
        const windowOffset = refWindow.current.getBoundingClientRect();

        const textLeft = textOffset ? textOffset.left : 0;
        const windowLeft = windowOffset ? windowOffset.left : 0;
        const relLeft = textLeft - windowLeft;
        const left = Math.max(relLeft, em(0.2));
        setArrowLeft(`${left}px`);
    }, []);

    React.useEffect(() => {
        if (!isOpen) return;

        const timer = setTimeout(updateSize, 0);
        window.addEventListener("resize", updateSize);

        return () => {
            clearTimeout(timer);
            window.removeEventListener("resize", updateSize);
        };
    }, [isOpen, updateSize]);

    React.useEffect(() => {
        return () => {
            setOpenID(prev => (prev === id ? null : prev));
        };
    }, [setOpenID, id]);

    const varRefTextSpanOnClick = () => {
        setOpenID(prev => (prev === id ? null : id));
    };

    return (
        <PeekViewSpan className={isOpen ? "lawtext-container-ref-open" : undefined}>

            <PeekViewTextSpan onClick={varRefTextSpanOnClick} ref={refText} className="lawtext-container-ref-text">
                <HTMLSentenceChildrenRun els={sentenceChildren} {...{ htmlOptions }} />
            </PeekViewTextSpan>

            {isOpen && (
                <div
                    style={{
                        width: "calc(100% - 1rem)",
                        padding: 0,
                        margin: 0,
                        textIndent: 0,
                        fontSize: 0,
                        fontWeight: "normal",
                        position: "absolute",
                        right: 0,
                        zIndex: 100,
                        color: "initial",
                    }}
                >

                    <div
                        style={{
                            width: "100%",
                            padding: 0,
                            margin: 0,
                            textIndent: 0,
                            fontSize: 0,
                            fontWeight: "normal",
                            position: "absolute",
                            color: "initial",
                        }}
                    >
                        <PeekViewFloatBlockInnerSpan>
                            <PeekViewArrowSpan style={arrowLeft ? { marginLeft: arrowLeft } : { visibility: "hidden" }} />
                            <PeekViewWindowSpan ref={refWindow}>
                                <PeekViewGroupProvider>
                                    <ChildComponent {...{ htmlOptions }} />
                                </PeekViewGroupProvider>
                            </PeekViewWindowSpan>
                        </PeekViewFloatBlockInnerSpan>
                    </div>
                </div>
            )}

        </PeekViewSpan>
    );
};

export default PeekView;
