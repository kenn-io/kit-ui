import type { InlineRenameActions, InlineRenameResult } from "./inline-rename.js";
export type { InlineRenameActions, InlineRenameResult };
import { type Snippet } from "svelte";
import type { TextInputSize } from "./text-input.js";
interface Props {
    /** The current name. The field starts with it, selected. */
    name: string;
    ariaLabel: string;
    /** Save the trimmed name, which may be blank. Not called when the name
     * is unchanged. */
    onsave: (name: string) => InlineRenameResult | Promise<InlineRenameResult>;
    /** The rename ended, saved or not: stop rendering the field. */
    onclose: () => void;
    /** The control that gets focus after the field is gone. Called once the
     * page has updated, so it can be one the field replaced. */
    returnFocus?: () => HTMLElement | null | undefined;
    /** Save when focus leaves. Otherwise the field stays open. */
    saveOnBlur?: boolean;
    size?: TextInputSize;
    disabled?: boolean;
    /** Buttons after the field, for a visible Save and Cancel. */
    actions?: Snippet<[InlineRenameActions]>;
    class?: string;
}
declare const InlineRename: import("svelte").Component<Props, {}, "">;
type InlineRename = ReturnType<typeof InlineRename>;
export default InlineRename;
