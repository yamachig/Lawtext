export const citedLawTitle = (lawNum: string, lawTitle: string): string => {
    const prefix = `${lawNum}（`;
    if (lawTitle.startsWith(prefix) && lawTitle.endsWith("）") && lawTitle.length > prefix.length + 1) {
        return lawTitle.slice(prefix.length, -1);
    }
    return lawTitle;
};
