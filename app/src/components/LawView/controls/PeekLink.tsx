import React from "react";
import { css, styled } from "styled-components";
import { Link } from "react-router-dom";
import { faArrowRight, faArrowUpRightFromSquare } from "@fortawesome/free-solid-svg-icons";
import FAIcon from "../../FAIcon.tsx";
import { saveScrollTopToHistory } from "../../../actions/scroll.ts";


const PeekLinkBoxDiv = styled.div`
    position: relative;
    padding-right: 2em;
`;

const peekLinkCSS = css`
    position: absolute;
    top: 0;
    right: 0;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 1.6em;
    height: 1.6em;
    line-height: 1;
    text-decoration: none;
    color: rgb(80, 80, 80);
    background-color: white;
    border: 1px solid rgb(190, 190, 190);
    border-radius: 0.25em;
    box-shadow: 0 1px 2px rgba(0, 0, 0, 0.15);
    & svg {
        width: 0.8em;
        height: 0.8em;
    }
    &:hover {
        color: rgb(33, 37, 41);
        background-color: rgb(233, 236, 239);
    }
`;

const PeekLinkA = styled.a`${peekLinkCSS}`;

const PeekLinkInternal = styled(Link)`${peekLinkCSS}`;

export const internalPeekLinkTo = (firstPart: string, targetPath: string) => (
    targetPath ? `/${firstPart}/${targetPath}` : `/${firstPart}`
);

export const externalPeekLinkHref = (lawNum: string, targetPath: string | undefined) => (
    targetPath ? `#/${lawNum}/${targetPath}` : `#/${lawNum}`
);

export type PeekLinkTarget =
    | { scope: "internal", to: string }
    | { scope: "external", href: string };

export interface PeekLinkBoxProps {
    target: PeekLinkTarget,
    children?: React.ReactNode,
}

export const PeekLinkBox = (props: PeekLinkBoxProps) => {
    const { target, children } = props;
    return (
        <PeekLinkBoxDiv>
            {(target.scope === "internal") ? (
                <PeekLinkInternal
                    to={target.to}
                    replace={false}
                    onClick={saveScrollTopToHistory}
                    title="参照先へ移動"
                    aria-label="参照先へ移動"
                    className="lawtext-peek-link"
                >
                    <FAIcon icon={faArrowRight} />
                </PeekLinkInternal>
            ) : (
                <PeekLinkA
                    href={target.href}
                    target="_blank"
                    title="参照先を新しいタブで開く"
                    aria-label="参照先を新しいタブで開く"
                    className="lawtext-peek-link"
                >
                    <FAIcon icon={faArrowUpRightFromSquare} />
                </PeekLinkA>
            )}
            {children}
        </PeekLinkBoxDiv>
    );
};

export default PeekLinkBox;
