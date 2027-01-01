import { mount, type Component } from "svelte";

export function mountReactive<Props extends object, Exports extends Record<string, unknown>>(
  component: Component<Props, Exports>,
  host: HTMLElement,
  initial: NoInfer<Props>,
) {
  const props = $state({ ...initial });
  const mounted = mount(component, { target: host, props });
  return {
    host,
    component: mounted,
    update: (next: Partial<Props>) => Object.assign(props, next),
    mutate: (change: (props: Props) => void) => change(props),
  };
}
