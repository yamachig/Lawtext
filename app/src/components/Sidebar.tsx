import React from "react";
import { styled } from "styled-components";
import * as std from "lawtext/dist/src/law/std/index.js";
import { assertNever } from "lawtext/dist/src/util/index.js";
import type { EL } from "lawtext/dist/src/node/el/index.js";
import type { LawtextAppPageStateStruct } from "./LawtextAppPageState.ts";
import { downloadDocx as origDownloadDocx, downloadLawtext, downloadXml } from "../actions/download.ts";
import { openFile } from "../actions/openFile.ts";
import { scrollToLawAnchor } from "../actions/scroll.ts";
import type { Container } from "lawtext/dist/src/node/container/index.js";
import { make as makePath } from "lawtext/dist/src/path/v1/make.js";
import type { NavigateFunction } from "react-router-dom";
import getOnMessage from "../actions/getOnMessage.ts";
import type { FigDataManagerOptions } from "lawtext/dist/src/renderer/common/docx/FigDataManager.js";
import useSearchInput from "./useSearchInput.tsx";
import { faGear } from "@fortawesome/free-solid-svg-icons";
import { getAmendSupplProvisionGroups, isAmendSupplProvision } from "lawtext/dist/src/renderer/rules/law.js";
import { getAmendSupplProvisionsLabel } from "./LawView/controls/WrapHTMLAmendSupplProvisions.tsx";


const SidebarH1 = styled.h1`
    text-align: center;
    margin-top: 1rem;
    font-size: 2.5rem;
    color: rgb(75, 75, 75);
`;

const SidebarHeadDiv = styled.div`
    flex-grow: 0;
    margin-bottom: 1rem;
`;

interface DownloadOptions {
    figPDFType: FigDataManagerOptions["figPDFType"];
    includeAmendSupplProvisions: boolean;
}

const defaultDownloadOptions: DownloadOptions = {
    figPDFType: "render",
    includeAmendSupplProvisions: false,
};

const downloadOptionsStorageKey = "lawtext_app:download_options";

const figPDFTypeChoices: { value: FigDataManagerOptions["figPDFType"], label: string, description?: string }[] = [
    {
        value: "render",
        label: "添付PDFファイルを画像化してWord出力",
        description: "Wordファイルとして表示したり印刷するのに適しています。画像化に時間が掛かります。",
    },
    {
        value: "embed",
        label: "添付PDFファイルを埋め込んでWord出力",
        description: "元のPDFのまま埋め込み、画像化を行わないため高速です。埋め込まれたPDFはダブルクリックで開けます。",
    },
    {
        value: "embedAndRender",
        label: "添付PDFファイルを埋め込み＋画像化してWord出力",
    },
    {
        value: "srcText",
        label: "添付PDFファイルを含めずWord出力",
    },
];

const loadDownloadOptions = (): DownloadOptions => {
    try {
        const json = localStorage.getItem(downloadOptionsStorageKey);
        if (!json) return defaultDownloadOptions;
        const stored = JSON.parse(json) as Partial<DownloadOptions>;
        return {
            figPDFType: figPDFTypeChoices.some(c => c.value === stored.figPDFType)
                ? stored.figPDFType as DownloadOptions["figPDFType"]
                : defaultDownloadOptions.figPDFType,
            includeAmendSupplProvisions: typeof stored.includeAmendSupplProvisions === "boolean"
                ? stored.includeAmendSupplProvisions
                : defaultDownloadOptions.includeAmendSupplProvisions,
        };
    } catch {
        return defaultDownloadOptions;
    }
};

const useDownloadOptions = () => {
    const [downloadOptions, setDownloadOptions] = React.useState<DownloadOptions>(loadDownloadOptions);
    const updateDownloadOptions = React.useCallback((newOptions: Partial<DownloadOptions>) => {
        setDownloadOptions(prev => ({ ...prev, ...newOptions }));
    }, []);
    React.useEffect(() => {
        try {
            localStorage.setItem(downloadOptionsStorageKey, JSON.stringify(downloadOptions));
        } catch {
            //
        }
    }, [downloadOptions]);
    return [downloadOptions, updateDownloadOptions] as const;
};

const GearIcon: React.FC = () => {
    const [width, height, , , svgPathData] = faGear.icon;
    return (
        <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" fill="currentColor" viewBox={`0 0 ${width} ${height}`} aria-hidden="true" style={{ verticalAlign: "-0.15em" }}>
            {(Array.isArray(svgPathData) ? svgPathData : [svgPathData]).map(d => <path key={d} d={d} />)}
        </svg>
    );
};

const DownloadOptionsDropdown: React.FC<{
    downloadOptions: DownloadOptions,
    updateDownloadOptions: (newOptions: Partial<DownloadOptions>) => void,
}> = props => {
    const { downloadOptions, updateDownloadOptions } = props;
    const id = React.useId();
    return (
        <div className="dropdown d-flex">
            <button
                type="button"
                className="btn btn-sm btn-outline-secondary"
                data-bs-toggle="dropdown"
                data-bs-auto-close="outside"
                aria-expanded="false"
                style={{ padding: "0 6px" }}
                title="保存設定"
                aria-label="保存設定"
            >
                <GearIcon />
            </button>
            <div className="dropdown-menu" style={{ minWidth: "20rem", fontSize: ".875rem" }}>
                <h6 className="dropdown-header">
                    添付PDF（様式など）がある場合のWord出力方式：
                </h6>
                <div className="dropdown-item-text text-muted lh-1 small" style={{ whiteSpace: "normal" }}>
                    Word出力時に必要に応じて添付ファイルをダウンロードします。
                </div>
                {figPDFTypeChoices.map(choice => (
                    <label key={choice.value} className="dropdown-item" style={{ whiteSpace: "normal", cursor: "pointer" }}>
                        <div className="form-check mb-0">
                            <input
                                className="form-check-input"
                                type="radio"
                                name={`${id}-figPDFType`}
                                checked={downloadOptions.figPDFType === choice.value}
                                onChange={() => updateDownloadOptions({ figPDFType: choice.value })}
                            />
                            <span className="form-check-label">{choice.label}</span>
                            {choice.description && <div className="text-muted lh-1 small">{choice.description}</div>}
                        </div>
                    </label>
                ))}
                <div className="dropdown-divider"></div>
                <h6 className="dropdown-header">
                    その他の設定：
                </h6>
                <label className="dropdown-item" style={{ whiteSpace: "normal", cursor: "pointer" }}>
                    <div className="form-check mb-0">
                        <input
                            className="form-check-input"
                            type="checkbox"
                            checked={downloadOptions.includeAmendSupplProvisions}
                            onChange={e => updateDownloadOptions({ includeAmendSupplProvisions: e.target.checked })}
                        />
                        <span className="form-check-label">改正附則を含める</span>
                        <div className="text-muted lh-1 small">Word・Lawtext・法令XMLの保存に適用されます（「Word（選択した条のみ）」は選択範囲に従います）。</div>
                    </div>
                </label>
            </div>
        </div>
    );
};

const SidebarHead: React.FC<LawtextAppPageStateStruct> = props => {
    const { origState, navigate, origSetState } = props;

    const {
        editingKey,
        searchInput,
        searchDropdown,
    } = useSearchInput({
        searchInputStyle: {
            border: "none",
            padding: "0.45em",
            borderRadius: 0,
            borderBottomLeftRadius: ".25rem",
        },
    });

    const handleSearchSubmit = (event: React.FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        navigate(`/${editingKey.replace("/", "")}`);
    };

    const [downloadOptions, updateDownloadOptions] = useDownloadOptions();

    const downloadLawtextClick = () => {
        if (origState.law) {
            downloadLawtext(origState.law.el, downloadOptions.includeAmendSupplProvisions);
        }
    };

    const downloadXmlClick = (withAnnotation: boolean) => {
        if (origState.law) {
            downloadXml(origState.law.el, withAnnotation, downloadOptions.includeAmendSupplProvisions);
        }
    };

    const downloadDocx = (downloadSelection: boolean) => {
        if (origState.law) {
            origDownloadDocx({
                lawData: origState.law,
                downloadSelection,
                figPDFType: downloadOptions.figPDFType,
                includeAmendSupplProvisions: downloadOptions.includeAmendSupplProvisions,
                onMessage: getOnMessage({ key: `download-${new Date().toISOString()}`, origSetState }).onMessage,
            });
        }
    };

    return (
        <SidebarHeadDiv>
            <div className="container-fluid">
                <SidebarH1>
                    <a href={location.protocol + "//" + location.host + location.pathname + location.search}
                        style={{ color: "inherit" }}>Lawtext</a>
                </SidebarH1>

                {!origState.loadingLaw &&

                    <div className="list-group" style={{ textAlign: "center" }}>
                        <button
                            onClick={openFile}
                            className="list-group-item  list-group-item-action"
                            style={{ fontSize: "0.8em", padding: "0.5em" }}
                        >
                            法令ファイルを開く
                        </button>

                        <form
                            className="list-group-item "
                            style={{ fontSize: "0.8em", padding: 0 }}
                            onSubmit={handleSearchSubmit}
                        >
                            <div className="input-group input-group-sm">
                                {searchInput}
                                <button
                                    className="btn btn-secondary"
                                    type="submit"
                                    style={{ borderRadius: 0, borderBottomRightRadius: ".25rem" }}
                                >
                                    検索
                                </button>
                            </div>
                            {searchDropdown}

                        </form>

                    </div>

                }

                {origState.law &&
                    <div style={{ marginTop: "0.5rem", display: "flex" }}>
                        <span
                            style={{
                                fontSize: ".875rem",
                                whiteSpace: "nowrap",
                                paddingTop: "5px",
                            }}
                        >
                            保存：
                        </span>
                        <div>
                            <span className="btn-group btn-group-sm" role="group">
                                <button className="btn btn-outline-primary" onClick={() => downloadDocx(false)} title="Wordファイルを保存">Word</button>
                                <button
                                    onClick={downloadLawtextClick}
                                    className="btn btn-outline-primary"
                                    title="Lawtextファイルを保存"
                                >
                                    Lawtext
                                </button>
                                <div className="btn-group btn-group-sm" role="group">
                                    <button
                                        type="button"
                                        className="btn btn-outline-primary dropdown-toggle"
                                        data-bs-toggle="dropdown"
                                        aria-expanded="false"
                                        title="法令XMLを保存"
                                    >
                                        法令XML
                                    </button>
                                    <div className="dropdown-menu">
                                        <button
                                            className="dropdown-item"
                                            onClick={() => downloadXmlClick(false)}
                                        >
                                            法令標準XML
                                        </button>
                                        <button
                                            className="dropdown-item"
                                            onClick={() => downloadXmlClick(true)}
                                        >
                                            定義語・条項参照等のアノテーション付き法令XML
                                            <div className="text-muted lh-1 small" style={{ whiteSpace: "normal" }}>Lawtextで解析した定義語・条項参照等を、<code style={{ color: "inherit" }}>&quot;____&quot;</code>から始まる制御タグとして付与して出力します。</div>
                                        </button>
                                    </div>
                                </div>
                            </span>
                            <div style={{ marginTop: "0.2rem", display: "flex", alignItems: "stretch", gap: "0.2rem" }}>
                                <button type="button" className="btn btn-sm btn-outline-primary" style={{ padding: "0 8px" }} onClick={() => downloadDocx(true)} title="Wordファイルを保存（選択した条のみ）">Word（選択した条のみ）</button>
                                <DownloadOptionsDropdown downloadOptions={downloadOptions} updateDownloadOptions={updateDownloadOptions} />
                            </div>
                        </div >
                    </div >
                }

            </div >
        </SidebarHeadDiv >
    );
};


const SidebarBodyDiv = styled.div`
    flex-grow: 1;
    display: flex;
    flex-direction: column;
`;

const TOCItemDiv = styled.div`
    text-indent: -1em;
    overflow-x: hidden;
    overflow-y: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    cursor: pointer;
    &:hover {
        background-color: rgba(255, 255, 255, .8);
    }
`;

const TOCItemAnchor = styled.a`
    display: block;
    color: currentColor;
    text-decoration: none;
    text-indent: -1em;
    overflow-x: hidden;
    overflow-y: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    cursor: pointer;
    &:hover {
        background-color: rgba(255, 255, 255, .8);
        color: currentColor;
    }
`;

const LawNavDiv = styled.div`
    flex-grow: 1;
    flex-basis: 0;
    overflow-y: auto;
    border-top: 1px solid #d6d6d6;
    border-bottom: 1px solid #d6d6d6;
    padding: 0.4rem 0;
    font-size: 0.75em;
`;

interface TOCItemPropsForPath {
    containers: Map<EL, Container>,
    firstPart: string,
    navigate: NavigateFunction,
}

const TOCItem: React.FC<{el: std.StdEL, indent: number, text: string} & TOCItemPropsForPath> = props => {
    const container = props.containers.get(props.el);
    const path = (container && makePath(container)) ?? null;

    if (path) {
        const onClick: React.MouseEventHandler<HTMLAnchorElement> = (e) => {
            props.navigate(`/${props.firstPart}`);
            scrollToLawAnchor(props.el.id.toString());
            e.preventDefault();
            return false;
        };

        return (
            <TOCItemAnchor
                style={{
                    paddingLeft: (props.indent + 2) + "em",
                }}
                href={`#/${props.firstPart}/${path}`}
                onClick={onClick}
            >
                {props.text}
            </TOCItemAnchor>
        );

    } else {
        const onClick = () => {
            props.navigate(`/${props.firstPart}`);
            scrollToLawAnchor(props.el.id.toString());
        };

        return (
            <TOCItemDiv
                style={{
                    paddingLeft: (props.indent + 2) + "em",
                }}
                onClick={onClick}
            >
                {props.text}
            </TOCItemDiv>
        );
    }

};


const NavLaw: React.FC<{el: std.Law, indent: number} & TOCItemPropsForPath> = props => {
    return (
        <TOCItem
            {...props}
            text={props.el.children.find(std.isLawBody)?.children.find(std.isLawTitle)?.text() ?? ""}
        />
    );
};

const NavEnactStatement: React.FC<{el: std.EnactStatement, indent: number} & TOCItemPropsForPath> = props => {
    return (
        <TOCItem
            {...props}
            text={"制定文"}
        />
    );
};

const NavPreamble: React.FC<{el: std.Preamble, indent: number} & TOCItemPropsForPath> = props => {
    return (
        <TOCItem
            {...props}
            text={"前文"}
        />
    );
};

const NavTOC: React.FC<{el: std.TOC, indent: number} & TOCItemPropsForPath> = props => {
    const tocLabel = props.el.children.find((el) => el.tag === "TOCLabel") as std.TOCLabel | undefined;
    return tocLabel ? (
        <TOCItem
            {...props}
            text={tocLabel.text()}
        />
    ) : null;
};

const NavArticleGroup: React.FC<{
    el: std.MainProvision | std.Part | std.Chapter | std.Section | std.Subsection | std.Division,
    indent: number,
} & TOCItemPropsForPath> = props => {
    return (<>
        {[...props.el.children].map((el, i) => {
            if (std.isArticleGroup(el)) {
                return <NavArticleGroup
                    {...props}
                    key={i}
                    el={el}
                    indent={props.el.tag === "MainProvision" ? props.indent : props.indent + 1}
                />;

            } else if (std.isArticle(el)) {
                return <NavArticle
                    {...props}
                    key={i}
                    el={el}
                    indent={props.el.tag === "MainProvision" ? props.indent : props.indent + 1}
                />;

            } else if (el.tag === "PartTitle" || el.tag === "ChapterTitle" || el.tag === "SectionTitle" || el.tag === "SubsectionTitle" || el.tag === "DivisionTitle") {
                return (
                    <TOCItem
                        {...props}
                        key={i}
                        text={el.text()}
                    />
                );

            } else {
                console.error(`unexpected element! ${JSON.stringify(el, undefined, 2)}`);
                return <NavAnyLaw
                    {...props}
                    key={i}
                    el={el}
                    indent={props.indent}
                />;

            }
        })}
    </>);
};

const NavArticle: React.FC<{el: std.Article, indent: number} & TOCItemPropsForPath> = props => {
    const articleCaption = props.el.children.find((el) => el.tag === "ArticleCaption") as std.ArticleCaption | undefined;
    const articleTitle = props.el.children.find((el) => el.tag === "ArticleTitle") as std.ArticleCaption | undefined;

    if (articleTitle) {
        const name = articleTitle.text();
        let text = name;
        if (articleCaption) {
            const appendText = articleCaption.text();
            text += (appendText[0] === "（" ? "" : "　") + appendText;
        }
        return (
            <TOCItem
                {...props}
                text={text}
            />
        );

    } else {
        return null;
    }
};

const NavSupplProvision: React.FC<{el: std.SupplProvision, indent: number} & TOCItemPropsForPath> = props => {
    const supplProvisionLabel = props.el.children.find((el) => el.tag === "SupplProvisionLabel") as std.SupplProvisionLabel | undefined;

    if (supplProvisionLabel) {
        const name = supplProvisionLabel.text();
        const amendLawNum = props.el.attr.AmendLawNum || "";
        // eslint-disable-next-line no-irregular-whitespace
        const text = (name + (amendLawNum ? ("（" + amendLawNum + "）") : "")).replace(/[\s　]+/, "");

        return (
            <TOCItem
                {...props}
                text={text}
            />
        );

    } else {
        return null;
    }
};

const NavAmendSupplProvisions: React.FC<{els: std.SupplProvision[], indent: number} & TOCItemPropsForPath> = props => {
    const { els, ...rest } = props;
    if (els.length === 0) return null;
    return (
        <TOCItem
            {...rest}
            el={els[0]}
            text={getAmendSupplProvisionsLabel(els, false)}
        />
    );
};

const NavAppdxTable: React.FC<{el: std.AppdxTable, indent: number} & TOCItemPropsForPath> = props => {
    const appdxTableTitle = props.el.children.find((el) => el.tag === "AppdxTableTitle") as std.AppdxTableTitle | undefined;

    if (appdxTableTitle) {

        return (
            <TOCItem
                {...props}
                text={appdxTableTitle.text()}
            />
        );

    } else {
        return null;
    }
};

const NavAppdxStyle: React.FC<{el: std.AppdxStyle, indent: number} & TOCItemPropsForPath> = props => {
    const appdxStyleTitle = props.el.children.find((el) => el.tag === "AppdxStyleTitle") as std.AppdxStyleTitle | undefined;

    if (appdxStyleTitle) {

        return (
            <TOCItem
                {...props}
                text={appdxStyleTitle.text()}
            />
        );

    } else {
        return null;
    }
};

const NavAppdxFig: React.FC<{el: std.AppdxFig, indent: number} & TOCItemPropsForPath> = props => {
    const AppdxFigTitle = props.el.children.find((el) => el.tag === "AppdxFigTitle") as std.AppdxFigTitle | undefined;

    if (AppdxFigTitle) {

        return (
            <TOCItem
                {...props}
                text={AppdxFigTitle.text()}
            />
        );

    } else {
        return null;
    }
};

const NavAppdxFormat: React.FC<{el: std.AppdxFormat, indent: number} & TOCItemPropsForPath> = props => {
    const appdxFormatTitle = props.el.children.find((el) => el.tag === "AppdxFormatTitle") as std.AppdxFormatTitle | undefined;

    if (appdxFormatTitle) {

        return (
            <TOCItem
                {...props}
                text={appdxFormatTitle.text()}
            />
        );

    } else {
        return null;
    }
};

const NavAppdxNote: React.FC<{el: std.AppdxNote, indent: number} & TOCItemPropsForPath> = props => {
    const appdxNoteTitle = props.el.children.find((el) => el.tag === "AppdxNoteTitle") as std.AppdxNoteTitle | undefined;

    if (appdxNoteTitle) {

        return (
            <TOCItem
                {...props}
                text={appdxNoteTitle.text()}
            />
        );

    } else {
        return null;
    }
};


const NavAppdx: React.FC<{el: std.Appdx, indent: number} & TOCItemPropsForPath> = props => {
    const ArithFormulaNum = props.el.children.find((el) => el.tag === "ArithFormulaNum") as std.ArithFormulaNum | undefined;

    if (ArithFormulaNum) {

        return (
            <TOCItem
                {...props}
                text={ArithFormulaNum.text()}
            />
        );

    } else {
        return null;
    }
};

const NavAnyLaw: React.FC<{el: std.StdEL, indent: number} & TOCItemPropsForPath> = props => {
    const titleEL = props.el.children.find(c => typeof c !== "string" && c.tag.includes("Title")) as EL | undefined || props.el;

    if (titleEL) {

        return (
            <TOCItem
                {...props}
                text={titleEL.text()}
            />
        );

    } else {
        return null;
    }
};

const LawBody: React.FC<{el: std.LawBody} & TOCItemPropsForPath> = props => {
    const amendSupplProvisionGroups = getAmendSupplProvisionGroups(props.el.children);
    return (
        <>
            {props.el.children.map((el, i) => {
                if (el.tag === "LawTitle") {
                    return null;
                } else if (el.tag === "SupplProvision" && isAmendSupplProvision(el)) {
                    const group = amendSupplProvisionGroups.get(el);
                    if (!group) return null;
                    return <NavAmendSupplProvisions {...props} key={i} els={group} indent={0} />;
                } else if (el.tag === "EnactStatement") {
                    return <NavEnactStatement {...props} key={i} el={el} indent={0} />;
                } else if (el.tag === "TOC") {
                    return <NavTOC {...props} key={i} el={el} indent={0} />;
                } else if (el.tag === "Preamble") {
                    return <NavPreamble {...props} key={i} el={el} indent={0} />;
                } else if (el.tag === "MainProvision") {
                    return <NavArticleGroup {...props} key={i} el={el} indent={0} />;
                } else if (el.tag === "SupplProvision") {
                    return <NavSupplProvision {...props} key={i} el={el} indent={0} />;
                } else if (el.tag === "AppdxTable") {
                    return <NavAppdxTable {...props} key={i} el={el} indent={0} />;
                } else if (el.tag === "AppdxStyle") {
                    return <NavAppdxStyle {...props} key={i} el={el} indent={0} />;
                } else if (el.tag === "AppdxFig") {
                    return <NavAppdxFig {...props} key={i} el={el} indent={0} />;
                } else if (el.tag === "AppdxNote") {
                    return <NavAppdxNote {...props} key={i} el={el} indent={0} />;
                } else if (el.tag === "AppdxFormat") {
                    return <NavAppdxFormat {...props} key={i} el={el} indent={0} />;
                } else if (el.tag === "Appdx") {
                    return <NavAppdx {...props} key={i} el={el} indent={0} />;
                } else {
                    return assertNever(el);
                }
            })}
        </>
    );
};

const NavBlock: React.FC<{law: std.Law | null} & TOCItemPropsForPath> = props => {
    if (props.law) {
        const lawBody = props.law.children.find((el) => el.tag === "LawBody") as std.LawBody;
        return (
            <LawNavDiv>
                <NavLaw {...props} el={props.law} indent={0} />
                <LawBody {...props} el={lawBody}/>
            </LawNavDiv>
        );
    }
    return null;
};


const SidebarBody: React.FC<{law: std.Law | null} & TOCItemPropsForPath> = props => {
    const MemoNavBlock = React.useMemo(() => React.memo(NavBlock), []);
    return (
        <SidebarBodyDiv>
            <MemoNavBlock {...props} law={props.law} />
        </SidebarBodyDiv>
    );
};


const SidebarFooterDiv = styled.div`
    flex-shrink: 0;
    display: flex;
    flex-direction: column;
`;

const SidebarFooter: React.FC = () => {
    return (
        <SidebarFooterDiv>
            <div style={{ fontSize: "0.8em", padding: "0.3em 0.3em 0 0.3em", color: "rgb(140, 140, 140)", lineHeight: "1em" }}>
                法令検索・元データは<a href="https://laws.e-gov.go.jp/" target="_blank" rel="noreferrer">e-Gov法令検索</a>・<a href="https://laws.e-gov.go.jp/apitop/" target="_blank" rel="noreferrer">法令API</a>を使用しています。定義語・条項参照などの表示は<a href="https://github.com/yamachig/lawtext" target="_blank" rel="noreferrer">Lawtext</a>で別途解析・編集したものです。
            </div>
            <div style={{ fontSize: "0.8em", textAlign: "center", padding: "0.3em 0", color: "rgb(140, 140, 140)" }}>
                <span style={{ marginRight: "1em" }}>
                    <a href="https://github.com/yamachig/lawtext" target="_blank" rel="noreferrer">
                        GitHub
                    </a>
                    ・
                    <a href="https://yamachig.github.io/Lawtext/" target="_blank" rel="noreferrer">
                        Docs
                    </a>
                </span>
                &copy; 2017-{new Date().getFullYear()} yamachi
            </div>
        </SidebarFooterDiv >
    );
};


const SidebarDiv = styled.div`
    width: 100%;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    background-color: rgb(243, 243, 243);
`;

export const Sidebar: React.FC<LawtextAppPageStateStruct> = props => {
    return (
        <SidebarDiv>
            <SidebarHead {...props} />
            <SidebarBody
                law={props.origState.law?.el ?? null}
                containers={props.origState.law?.analysis.containersByEL ?? new Map()}
                firstPart={props.origState.navigatedPath.split("/")[0]}
                navigate={props.navigate}
            />
            <SidebarFooter />
        </SidebarDiv >
    );
};
