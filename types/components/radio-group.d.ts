import type { Component } from "svelte";
export type RadioGroupOptionIcon = Component<{
    size?: number;
    "aria-hidden"?: "true";
}>;
export interface RadioGroupOption {
    value: string;
    label: string;
    /** Optional secondary description line shown below the label. */
    description?: string;
    /** Optional short metadata text shown beside the label (e.g. a shortcut or default badge). */
    meta?: string;
    /** Optional leading icon rendered beside the label. */
    icon?: RadioGroupOptionIcon;
    disabled?: boolean;
}
