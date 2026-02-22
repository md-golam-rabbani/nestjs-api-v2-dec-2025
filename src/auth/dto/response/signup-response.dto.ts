import { User } from '../../../users/entities/user.entity';

export interface SignupResponse {
  _id: string;
  firstName: string;
  lastName?: string;
  email: string;
  phone: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export class SignupResponseDto {
  _id!: string;
  firstName!: string;
  lastName?: string;
  email!: string;
  phone!: string;
  isActive!: boolean;
  createdAt!: Date;
  updatedAt!: Date;

  static fromEntity(user: User): SignupResponse {
    const {
      password,
      refreshToken,
      setDatesBeforeInsert,
      setDatesBeforeUpdate,
      ...result
    } = user as any;
    return result;
  }
}
