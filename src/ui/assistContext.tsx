import { createContext, useContext } from 'react';

import type { AssistClient } from '../ai/assistClient';

const AssistClientContext = createContext<AssistClient | null>(null);

export function AssistClientProvider({
  client,
  children,
}: {
  client: AssistClient | null;
  children: React.ReactNode;
}) {
  return <AssistClientContext.Provider value={client}>{children}</AssistClientContext.Provider>;
}

export function useAssistClient(): AssistClient | null {
  return useContext(AssistClientContext);
}
