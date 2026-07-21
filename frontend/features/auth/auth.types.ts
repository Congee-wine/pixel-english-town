export type AuthUser = {
  id: string;
  email: string;
  name: string | null;
  role: string;
};

export type AuthStatus = 'loading' | 'authenticated' | 'unauthenticated';

export type AuthResponse = {
  user: AuthUser;
  token: string;
};
