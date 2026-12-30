/** The shortcut scope that is active inside the dialog around the calling
 * component when nothing is open over that dialog: the root scope outside
 * every dialog that pauses shortcuts. Call it while the component starts. */
export declare function surroundingShortcutScope(): () => string;
/** Tells the content of a dialog which scope the dialog pushes, if any. */
export declare function provideShortcutScope(own: () => string | undefined): void;
