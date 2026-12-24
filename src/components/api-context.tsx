"use client";

import { createContext, useContext } from "react";

/**
 * Where the chat, the lists and the cart send their requests. Signed in, that
 * is the server. On /sample it is code running in the page, and `sample` is
 * true so that a component can leave out what the sample doesn't have.
 *
 * Nothing here imports the sample: /sample hands it in.
 */
export interface Api {
  fetch: typeof fetch;
  sample: boolean;
}

const ApiContext = createContext<Api>({
  fetch: (input, init) => fetch(input, init),
  sample: false
});

export const ApiProvider = ApiContext.Provider;
export const useApi = () => useContext(ApiContext);
