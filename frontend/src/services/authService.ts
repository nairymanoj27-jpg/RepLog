import { apiRequest } from "@/lib/api";
import type { User } from "@/types";

interface AuthResponse {
  user: User;
  message: string;
}

export const authService = {
  me: () => apiRequest<User>("/auth/me"),
  login: (email: string, password: string) =>
    apiRequest<AuthResponse>("/auth/login", {
      method: "POST",
      body: { email, password },
    }),
  register: (email: string, password: string, displayName?: string) =>
    apiRequest<AuthResponse>("/auth/register", {
      method: "POST",
      body: {
        email,
        password,
        ...(displayName ? { display_name: displayName } : {}),
      },
    }),
  logout: () => apiRequest<{ message: string }>("/auth/logout", { method: "POST" }),
};
