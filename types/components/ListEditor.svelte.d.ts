import { type Snippet } from "svelte";
declare function $$render<T>(): {
    props: {
        /** Items rendered as editable rows. */
        items: readonly T[];
        /** Singular noun used in accessible labels (e.g. "argument", "header"). */
        itemLabel: string;
        /** Visible label for the add button. Defaults to `Add ${itemLabel}`. */
        addLabel?: string;
        /** Accessible name for each row's remove button. */
        removeLabel?: (item: T, index: number) => string;
        /** Optional key extractor for keyed rendering. Defaults to row index. */
        key?: (item: T, index: number) => string | number;
        disabled?: boolean;
        onAdd: () => void;
        onRemove: (index: number) => void;
        /** Renders the editable controls for a single row. */
        row: Snippet<[T, number]>;
        class?: string;
    };
    exports: {};
    bindings: "";
    slots: {};
    events: {};
};
declare class __sveltets_Render<T> {
    props(): ReturnType<typeof $$render<T>>['props'];
    events(): ReturnType<typeof $$render<T>>['events'];
    slots(): ReturnType<typeof $$render<T>>['slots'];
    bindings(): "";
    exports(): {};
}
interface $$IsomorphicComponent {
    new <T>(options: import('svelte').ComponentConstructorOptions<ReturnType<__sveltets_Render<T>['props']>>): import('svelte').SvelteComponent<ReturnType<__sveltets_Render<T>['props']>, ReturnType<__sveltets_Render<T>['events']>, ReturnType<__sveltets_Render<T>['slots']>> & {
        $$bindings?: ReturnType<__sveltets_Render<T>['bindings']>;
    } & ReturnType<__sveltets_Render<T>['exports']>;
    <T>(internal: unknown, props: ReturnType<__sveltets_Render<T>['props']> & {}): ReturnType<__sveltets_Render<T>['exports']>;
    z_$$bindings?: ReturnType<__sveltets_Render<any>['bindings']>;
}
declare const ListEditor: $$IsomorphicComponent;
type ListEditor<T> = InstanceType<typeof ListEditor<T>>;
export default ListEditor;
