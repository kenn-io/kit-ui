export type SegmentedControlTone = "info" | "success" | "warning" | "danger";
export interface SegmentedControlOption {
    value: string;
    label: string;
    title?: string;
    disabled?: boolean;
    /** Per-segment semantic accent. In the borderless variant a toned
     * segment tints its ink and border even while inactive; when active
     * it takes the full tone band. Untoned segments keep the default
     * accent when active. */
    tone?: SegmentedControlTone;
}
