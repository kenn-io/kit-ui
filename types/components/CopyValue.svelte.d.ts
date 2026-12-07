interface Props {
    value: string;
    label: string;
    ariaLabel?: string;
    mono?: boolean;
    copiedLabel?: string;
    failedLabel?: string;
}
declare const CopyValue: import("svelte").Component<Props, {}, "">;
type CopyValue = ReturnType<typeof CopyValue>;
export default CopyValue;
