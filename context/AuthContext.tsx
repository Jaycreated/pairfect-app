import { api } from '@/services/api';
import { clearLocalMessageCount } from '@/services/messageService';
import { SignInCredentials, SignUpData, User } from '@/types/auth';
// import { clearSentryUser, setSentryUser } from '@/utils/sentry';
import { Storage } from '@/utils/storage';
import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useToast } from './ToastContext';

type AuthContextType = {
  // User state
  user: User | null;
  profile: User | null;
  isProfileLoading: boolean;
  
  // Auth methods
  signIn: (credentials: SignInCredentials) => Promise<User>;
  signUp: (data: SignUpData) => Promise<User>;
  signOut: () => Promise<void>;
  
  // Loading and error states
  isLoading: boolean;
  error: string | null;
  
  // Profile methods
  updateProfile: (userData: Partial<User>) => Promise<Partial<User>>;
  refreshProfile: () => Promise<void>;
};

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isProfileLoading, setIsProfileLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Load user profile from backend using current auth token
  const loadProfile = useCallback(async () => {
    setIsProfileLoading(true);
    try {
      const response = await api.getProfile();
      console.log('[AuthContext] loadProfile response:', response);
      if (response.data?.user) {
        // Get the token from storage to include in user object
        const token = await Storage.getItem('auth_token');
        const userWithToken = {
          ...response.data.user,
          token: token || ''
        };
        console.log('[AuthContext] loaded user profile with access flag:', {
          id: userWithToken.id,
          has_chat_access: userWithToken.has_chat_access,
          payment_reference: userWithToken.payment_reference,
        });
        setUser(userWithToken);
        setProfile(userWithToken);
      }
    } catch (error) {
      console.error('Failed to load profile:', error);
      // If profile load fails, token might be invalid
      throw error;
    } finally {
      setIsProfileLoading(false);
    }
  }, []);

  // Update profile function
  const updateProfile = async (userData: Partial<User>) => {
    try {
      const response = await api.updateProfile(userData);
      if (response.data) {
        setProfile(prev => ({ ...prev, ...response.data } as User));
        setUser(prev => ({ ...prev, ...response.data } as User));
      }
      return response.data;
    } catch (error) {
      console.error('Update profile error:', error);
      throw error;
    }
  };

  // Refresh profile function
  const refreshProfile = useCallback(async () => {
    await loadProfile();
  }, [loadProfile]);

  // Check if user is logged in on initial load
  useEffect(() => {
    const checkAuth = async () => {
      try {
        const token = await Storage.getItem('auth_token');
        
        if (token) {
          // If we have a token, try to load the user profile
          try {
            await loadProfile();
          } catch (error) {
            // If profile load fails, token is likely invalid
            console.error('Profile load failed, clearing auth:', error);
            await Storage.deleteItem('auth_token');
            setUser(null);
            setProfile(null);
          }
        }
        // If no token, user stays null (will show login screen)
      } catch (error) {
        console.error('Auth check failed:', error);
        // On error, clear any invalid auth state
        await Storage.deleteItem('auth_token');
        setUser(null);
        setProfile(null);
      } finally {
        // Always set loading to false so the app can render
        setIsLoading(false);
      }
    };

    checkAuth();
  }, [loadProfile]);

  const { showToast } = useToast();

  const signIn = async ({ email, password }: SignInCredentials): Promise<User> => {
    setError(null);
    setIsLoading(true);

    try {
      const response = await api.login(email, password);

      if (!response.data || response.error) {
        let errorMessage = 'Failed to sign in';
        
        // Handle specific error cases
        if (response.error?.status === 401) {
          errorMessage = 'Incorrect email or password';
        } else if (response.error?.message) {
          errorMessage = response.error.message;
        }
        
        throw new Error(errorMessage);
      }

      const { token, user: userData } = response.data as { token: string; user: User };

      if (!token || !userData) {
        throw new Error('Authentication failed: Invalid response from server');
      }

      // Persist token for subsequent API requests
      await Storage.setItem('auth_token', token);

      // Create user object with token
      const userWithToken = { ...userData, token };
      
      // Clear cached message count for new user
      await clearLocalMessageCount();
      
      setUser(userWithToken);
      setProfile(userWithToken);
      
      // Sentry user tracking disabled
      // setSentryUser(String(userData.id), userData.email, userData.name);
      
      // Show success toast
      showToast('Login successful!', 'success');

      return userWithToken;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Failed to sign in';
      setError(errorMessage);
      showToast(errorMessage, 'error'); // Show error toast
      throw error;
    } finally {
      setIsLoading(false);
    }
  };

  const signUp = async (data: SignUpData): Promise<User> => {
    setError(null);
    setIsLoading(true);

    try {
      const response = await api.register({
        email: data.email,
        password: data.password,
        name: data.name,
        sexualOrientation: data.sexualOrientation || ''
      });

      if (!response || response.error) {
        const message = response?.error?.message || 'Failed to register';
        throw new Error(message);
      }

      const { token, user: userData } = response.data as { token: string; user: User };

      if (!token || !userData) {
        throw new Error('Registration failed: Invalid response from server');
      }

      // Persist token (api.register also saves token, but ensure it's stored)
      await Storage.setItem('auth_token', token);

      const userWithToken = { ...userData, token };
      setUser(userWithToken);
      setProfile(userWithToken);

      const { showToast } = useToast();
      showToast('Registration successful!', 'success');

      return userWithToken;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Failed to sign up';
      setError(errorMessage);
      throw error;
    } finally {
      setIsLoading(false);
    }
  };

  const signOut = async () => {
    try {
      // Call the logout API endpoint if a token exists
      const token = await Storage.getItem('auth_token');
      if (token) {
        try {
          await api.logout();
        } catch (error) {
          console.warn('Logout API call failed, but continuing with local sign out', error);
          // Continue with local sign out even if API call fails
        }
      }

      // Clear all auth state
      await Storage.deleteItem('auth_token');
      await clearLocalMessageCount(); // Clear cached message count on logout
      // clearSentryUser(); // Sentry disabled
      setUser(null);
      setProfile(null);
      setError(null);

      // Navigation will be handled by the layout based on user state
    } catch (error) {
      console.error('Logout failed:', error);
      throw error;
    }
  };

  return (
    <AuthContext.Provider 
      value={{ 
        user, 
        profile,
        isProfileLoading,
        signIn, 
        signUp, 
        signOut, 
        isLoading, 
        error,
        updateProfile,
        refreshProfile
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}