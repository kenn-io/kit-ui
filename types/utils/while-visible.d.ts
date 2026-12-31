/** Start work each time the page becomes visible and stop it when hidden.
 * Return a function that stops the work and removes the listener. */
export declare function whileVisible(start: () => () => void): () => void;
