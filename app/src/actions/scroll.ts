const blinkOnceClassName = "blink-once";

const getScrollBox = () => document.getElementsByClassName("law-anchor-scroll-box")[0];

const scrollTopStateKey = "lawtextScrollTop";

export const saveScrollTopToHistory = (): void => {
    const scrollEL = getScrollBox();
    if (!scrollEL) return;
    window.history.replaceState({ ...(window.history.state ?? {}), [scrollTopStateKey]: scrollEL.scrollTop }, "");
};

export const restoreScrollTopFromHistory = (): boolean => {
    const scrollTop = (window.history.state as Record<string, unknown> | null)?.[scrollTopStateKey];
    if (typeof scrollTop !== "number") return false;
    const scrollEL = getScrollBox();
    if (!scrollEL) return false;
    scrollEL.scrollTop = scrollTop;
    return true;
};

export const scrollToLawAnchor = (id: string): void => {
    for (const el of Array.from(document.getElementsByClassName("law-anchor"))) {
        if ((el as HTMLElement).dataset.el_id === id) {
            for (let details = el.parentElement?.closest("details"); details; details = details.parentElement?.closest("details")) {
                if (!details.open) details.open = true;
            }

            const scrollEL = getScrollBox();
            if (!scrollEL) return;
            const elRect = el.getBoundingClientRect();
            const scrollELRect = scrollEL.getBoundingClientRect();
            scrollEL.scrollTop += elRect.top - scrollELRect.top - 60;

            if (el.nextSibling && el.nextSibling instanceof Element && !el.nextSibling.classList.contains(blinkOnceClassName)) {
                const blinkEl = el.nextSibling;
                blinkEl.classList.add(blinkOnceClassName);
                setTimeout(() => {
                    blinkEl.classList.remove(blinkOnceClassName);
                }, 5000);
            }
            return;
        }
    }
    console.error(`scrollToLawAnchor(id=${id}) could not find id.`);
};
