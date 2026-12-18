import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { useAuthStore } from "@/stores/auth.store";
import { authService } from "@/services/auth.service";
import { enrichUserWithProfile } from "@/services/profile.service";
import type { LoginDto, RegisterDto, ChangePasswordDto, MessageResponseDto } from "@/types/auth";
import type { UserProfile } from "@/types/api";

export function useAuth() {
  const router = useRouter();
  const {
    user,
    token,
    role,
    isAuthenticated,
    isLoading,
    isInitialized,
    setAuth,
    setUser,
    clearAuth,
    setLoading,
  } = useAuthStore();

  const login = React.useCallback(
    async (dto: LoginDto): Promise<UserProfile> => {
      setLoading(true);
      try {
        const response = await authService.login(dto);
        setAuth(response.user, response.tokens.accessToken);
        const enrichedUser = await enrichUserWithProfile(response.user);
        setUser(enrichedUser);
        toast.success("Đăng nhập thành công!", {
          description: `Chào mừng ${enrichedUser.fullName} quay trở lại.`,
        });
        return enrichedUser;
      } catch (error) {
        throw error;
      } finally {
        setLoading(false);
      }
    },
    [setAuth, setUser, setLoading]
  );

  const register = React.useCallback(
    async (dto: RegisterDto): Promise<UserProfile> => {
      setLoading(true);
      try {
        await authService.register(dto);
        // Sau khi tạo tài khoản thành công, tự động đăng nhập để thiết lập phiên làm việc
        const loginResponse = await authService.login({
          email: dto.email,
          password: dto.password,
        });
        setAuth(loginResponse.user, loginResponse.tokens.accessToken);
        const enrichedUser = await enrichUserWithProfile(loginResponse.user);
        setUser(enrichedUser);
        toast.success("Đăng ký tài khoản thành công!", {
          description: `Chào mừng ${enrichedUser.fullName} đến với TOEIC Path AI.`,
        });
        return enrichedUser;
      } catch (error) {
        throw error;
      } finally {
        setLoading(false);
      }
    },
    [setAuth, setUser, setLoading]
  );

  const loginWithGoogle = React.useCallback(
    async (idToken: string): Promise<UserProfile> => {
      setLoading(true);
      try {
        const response = await authService.loginWithGoogle(idToken);
        setAuth(response.user, response.tokens.accessToken);
        const enrichedUser = await enrichUserWithProfile(response.user);
        setUser(enrichedUser);
        toast.success("Đăng nhập Google thành công!", {
          description: `Chào mừng ${enrichedUser.fullName} đến với TOEIC Path AI.`,
        });
        return enrichedUser;
      } catch (error) {
        throw error;
      } finally {
        setLoading(false);
      }
    },
    [setAuth, setUser, setLoading]
  );

  const logout = React.useCallback(
    async (redirectUrl = "/login") => {
      setLoading(true);
      try {
        await authService.logout();
      } catch {
        // Continue local cleanup even if server request fails
      } finally {
        clearAuth();
        toast.info("Đã đăng xuất", {
          description: "Hẹn gặp lại bạn trong các buổi học tiếp theo.",
        });
        if (redirectUrl) {
          router.push(redirectUrl);
        }
      }
    },
    [clearAuth, router, setLoading]
  );

  const refreshProfile = React.useCallback(async (): Promise<UserProfile | null> => {
    try {
      const freshUser = await authService.getProfile();
      const enrichedUser = await enrichUserWithProfile(freshUser);
      setUser(enrichedUser);
      return enrichedUser;
    } catch {
      return null;
    }
  }, [setUser]);

  const changePassword = React.useCallback(
    async (dto: ChangePasswordDto): Promise<MessageResponseDto> => {
      setLoading(true);
      try {
        const response = await authService.changePassword(dto);
        toast.success("Đổi mật khẩu thành công!", {
          description: "Mật khẩu của bạn đã được cập nhật an toàn.",
        });
        return response;
      } catch (error) {
        throw error;
      } finally {
        setLoading(false);
      }
    },
    [setLoading]
  );

  return {
    user,
    token,
    role,
    isAuthenticated,
    isLoading,
    isInitialized,
    login,
    register,
    loginWithGoogle,
    logout,
    refreshProfile,
    changePassword,
  };
}
