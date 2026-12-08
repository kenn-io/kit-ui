interface Props {
    command: string | string[];
    label?: string;
    ariaLabel?: string;
    wrap?: boolean;
    width?: "fit" | "fill";
    copiedLabel?: string;
    failedLabel?: string;
    oncopy?: (text: string, ok: boolean) => void;
    class?: string;
}
declare const CopyCommand: import("svelte").Component<Props, {}, "">;
type CopyCommand = ReturnType<typeof CopyCommand>;
export default CopyCommand;
