/** The shortcut scope that is active inside the dialog around the calling
 * component when nothing is open over that dialog: the root scope outside
 * every dialog that pauses shortcuts. Call it while the component starts. */
export declare function surroundingShortcutScope(): () => string;
/** Suspends the app's shortcuts while the calling dialog is mounted and `wanted`
 * returns true. Call it while the dialog starts. */
export declare function pauseAppShortcuts(scope: string, wanted: () => boolean): void;
