export type User = { id: string; name: string; email: string };

export const authProvider = {
  async getAccessToken(): Promise<string | null> {
    const { Clerk } = globalThis as typeof globalThis & { Clerk?: { session?: { getToken(): Promise<string | null> } } };
    return Clerk?.session?.getToken() ?? null;
  },
};
