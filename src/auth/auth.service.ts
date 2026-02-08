import {
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { instanceToPlain } from 'class-transformer';
import { SignupDto } from './dto/request/signup.dto';
import { LoginDto } from './dto/request/login.dto';
import { ForgotPasswordDto } from './dto/request/forgot-password.dto';
import { VerifyOtpDto } from './dto/request/verify-otp.dto';
import { ConfirmPasswordDto } from './dto/request/confirm-password.dto';
import { RefreshTokenDto } from './dto/request/refresh-token.dto';
import { AuthRepository } from './auth.repository';
import { HashService } from './services/hash.service';
import { JwtService } from './services/jwt.service';
import { AuthResponseDto } from './dto/response/auth-response.dto';
import { UserResponseDto } from '../users/dto/response/user-response.dto';

@Injectable()
export class AuthService {
  constructor(
    private readonly authRepository: AuthRepository,
    private readonly hashService: HashService,
    private readonly jwtService: JwtService,
  ) {}

  async signup(signupDto: SignupDto): Promise<AuthResponseDto> {
    const { email, password, firstName, lastName, phone } = signupDto;

    const existingUser = await this.authRepository.findByEmail(email);
    if (existingUser) {
      throw new ConflictException('User with this email already exists');
    }

    const hashedPassword = await this.hashService.hashPassword(password);

    const user = await this.authRepository.create({
      email,
      password: hashedPassword,
      firstName,
      lastName,
      phone,
      isActive: true,
      isVerified: false,
    });

    const accessToken = await this.jwtService.generateAccessToken({
      sub: user._id,
      email: user.email,
    });

    const refreshTokenExpiry = this.jwtService.getRefreshTokenExpiryDate();
    const refreshToken = await this.jwtService.generateRefreshToken({
      sub: user._id,
      email: user.email,
    });

    await this.authRepository.updateRefreshToken(
      user._id,
      refreshToken,
      refreshTokenExpiry,
    );

    const userResponse = instanceToPlain(user, {
      groups: ['response'],
    }) as UserResponseDto;

    return {
      accessToken,
      refreshToken,
      user: userResponse,
    };
  }

  async login(loginDto: LoginDto): Promise<AuthResponseDto> {
    const { email, password } = loginDto;

    const user = await this.authRepository.findByEmail(email);
    if (!user || !user.password) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const isPasswordValid = await this.hashService.comparePasswords(
      password,
      user.password,
    );
    if (!isPasswordValid) {
      throw new UnauthorizedException('Invalid credentials');
    }

    if (!user.isActive) {
      throw new UnauthorizedException('User account is inactive');
    }

    const accessToken = await this.jwtService.generateAccessToken({
      sub: user._id,
      email: user.email,
    });

    const refreshTokenExpiry = this.jwtService.getRefreshTokenExpiryDate();
    const refreshToken = await this.jwtService.generateRefreshToken({
      sub: user._id,
      email: user.email,
    });

    await this.authRepository.updateRefreshToken(
      user._id,
      refreshToken,
      refreshTokenExpiry,
    );

    const userResponse = instanceToPlain(user, {
      groups: ['response'],
    }) as UserResponseDto;

    return {
      accessToken,
      refreshToken,
      user: userResponse,
    };
  }

  async forgotPassword(
    forgotPasswordDto: ForgotPasswordDto,
  ): Promise<{ message: string; otp: string }> {
    const { email } = forgotPasswordDto;

    const user = await this.authRepository.findByEmail(email);
    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    const otp = this.generateOtp();
    const otpExpiry = this.jwtService.getOtpExpiryDate();

    await this.authRepository.updateOtp(email, otp, otpExpiry);

    return {
      message: 'OTP sent to your email',
      otp, // In production, send this via email service
    };
  }

  async verifyOtp(
    verifyOtpDto: VerifyOtpDto,
  ): Promise<{ valid: boolean; message: string }> {
    const { email, otp } = verifyOtpDto;

    const user = await this.authRepository.findByEmail(email);
    if (!user || !user.otp) {
      throw new UnauthorizedException('Invalid or expired OTP');
    }

    if (user.otpExpiresAt && new Date() > user.otpExpiresAt) {
      await this.authRepository.clearOtp(email);
      throw new UnauthorizedException('OTP has expired');
    }

    if (user.otp !== otp) {
      throw new UnauthorizedException('Invalid OTP');
    }

    return {
      valid: true,
      message: 'OTP verified successfully',
    };
  }

  async confirmPassword(
    confirmPasswordDto: ConfirmPasswordDto,
  ): Promise<{ message: string }> {
    const { email, otp, newPassword } = confirmPasswordDto;

    const user = await this.authRepository.findByEmail(email);
    if (!user || !user.otp) {
      throw new UnauthorizedException('Invalid or expired OTP');
    }

    if (user.otpExpiresAt && new Date() > user.otpExpiresAt) {
      await this.authRepository.clearOtp(email);
      throw new UnauthorizedException('OTP has expired');
    }

    if (user.otp !== otp) {
      throw new UnauthorizedException('Invalid OTP');
    }

    const hashedPassword = await this.hashService.hashPassword(newPassword);
    await this.authRepository.updatePassword(user._id, hashedPassword);

    return {
      message: 'Password reset successfully',
    };
  }

  async refreshTokens(
    refreshTokenDto: RefreshTokenDto,
  ): Promise<{ accessToken: string }> {
    const { refreshToken } = refreshTokenDto;

    try {
      const payload = await this.jwtService.verifyRefreshToken(refreshToken);
      const userId =
        typeof payload.sub === 'string' ? payload.sub : String(payload.sub);

      const user = await this.authRepository.findById(userId);
      if (!user || user.refreshToken !== refreshToken) {
        throw new UnauthorizedException('Invalid refresh token');
      }

      if (
        user.refreshTokenExpiresAt &&
        new Date() > user.refreshTokenExpiresAt
      ) {
        throw new UnauthorizedException('Refresh token has expired');
      }

      const accessToken = await this.jwtService.generateAccessToken({
        sub: user._id,
        email: user.email,
      });

      return { accessToken };
    } catch {
      throw new UnauthorizedException('Invalid refresh token');
    }
  }

  async logout(userId: string): Promise<{ message: string }> {
    await this.authRepository.clearRefreshToken(userId);
    return {
      message: 'Logged out successfully',
    };
  }

  private generateOtp(): string {
    return Math.floor(100000 + Math.random() * 900000).toString();
  }
}
