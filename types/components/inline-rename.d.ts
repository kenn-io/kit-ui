/** What a save did. Return nothing when the name was saved. Return a message
 * to show it and keep the field open, or `false` to keep it open when the app
 * reports the failure elsewhere. A thrown error shows its message. */
export type InlineRenameResult = string | false | void;
/** What the `actions` snippet gets, to draw Save and Cancel buttons. */
export interface InlineRenameActions {
    /** The text in the field, as typed. */
    name: string;
    saving: boolean;
    save: () => void;
    cancel: () => void;
}
