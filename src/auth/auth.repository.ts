import { MongoRepository } from 'typeorm';
import { InjectRepository } from '@nestjs/typeorm';
import { Injectable } from '@nestjs/common';
import { ObjectId } from 'mongodb';
import { User } from '../users/entities/user.entity';

@Injectable()
export class AuthRepository {
  constructor(
    @InjectRepository(User)
    private readonly repository: MongoRepository<User>,
  ) {}

  async findByEmail(email: string): Promise<User | null> {
    return await this.repository.findOne({ where: { email } });
  }

  async findById(id: string): Promise<User | null> {
    return await this.repository.findOne({
      where: { _id: new ObjectId(id) },
    });
  }

  async create(user: Partial<User>): Promise<User> {
    const newUser = this.repository.create(user);
    return await this.repository.save(newUser);
  }

  async updateRefreshToken(
    userId: string,
    refreshToken: string,
    expiresAt: Date,
  ): Promise<User | null> {
    const result = await this.repository.findOneAndUpdate(
      { _id: new ObjectId(userId) },
      {
        $set: {
          refreshToken,
          refreshTokenExpiresAt: expiresAt,
        },
      },
      { returnDocument: 'after' },
    );
    return result as unknown as User | null;
  }

  async updateOtp(
    email: string,
    otp: string,
    expiresAt: Date,
  ): Promise<User | null> {
    const result = await this.repository.findOneAndUpdate(
      { email },
      {
        $set: {
          otp,
          otpExpiresAt: expiresAt,
        },
      },
      { returnDocument: 'after' },
    );
    return result as unknown as User | null;
  }

  async clearRefreshToken(userId: string): Promise<User | null> {
    const result = await this.repository.findOneAndUpdate(
      { _id: new ObjectId(userId) },
      {
        $unset: {
          refreshToken: 1,
          refreshTokenExpiresAt: 1,
        },
      },
      { returnDocument: 'after' },
    );
    return result as unknown as User | null;
  }

  async clearOtp(email: string): Promise<User | null> {
    const result = await this.repository.findOneAndUpdate(
      { email },
      {
        $unset: {
          otp: 1,
          otpExpiresAt: 1,
        },
      },
      { returnDocument: 'after' },
    );
    return result as unknown as User | null;
  }

  async updatePassword(
    userId: string,
    hashedPassword: string,
  ): Promise<User | null> {
    const result = await this.repository.findOneAndUpdate(
      { _id: new ObjectId(userId) },
      {
        $set: {
          password: hashedPassword,
        },
        $unset: {
          otp: 1,
          otpExpiresAt: 1,
        },
      },
      { returnDocument: 'after' },
    );
    return result as unknown as User | null;
  }

  async updateEmailVerified(userId: string): Promise<User | null> {
    const result = await this.repository.findOneAndUpdate(
      { _id: new ObjectId(userId) },
      {
        $set: {
          isVerified: true,
        },
      },
      { returnDocument: 'after' },
    );
    return result as unknown as User | null;
  }
}
