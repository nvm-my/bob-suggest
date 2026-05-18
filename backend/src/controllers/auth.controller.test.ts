import { Request, Response } from 'express';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import * as authController from './auth.controller';
import { query, queryOne, execute } from '../config/database';

// Mock dependencies
jest.mock('../config/database');
jest.mock('bcrypt');
jest.mock('jsonwebtoken');

const mockQuery = query as jest.MockedFunction<typeof query>;
const mockQueryOne = queryOne as jest.MockedFunction<typeof queryOne>;
const mockExecute = execute as jest.MockedFunction<typeof execute>;
const mockBcryptHash = bcrypt.hash as jest.MockedFunction<typeof bcrypt.hash>;
const mockBcryptCompare = bcrypt.compare as jest.MockedFunction<typeof bcrypt.compare>;
const mockJwtSign = jwt.sign as jest.MockedFunction<typeof jwt.sign>;

describe('Auth Controller', () => {
  let mockRequest: Partial<Request>;
  let mockResponse: Partial<Response>;
  let responseJson: jest.Mock;
  let responseStatus: jest.Mock;

  beforeEach(() => {
    responseJson = jest.fn().mockReturnThis();
    responseStatus = jest.fn().mockReturnThis();
    
    mockRequest = {
      body: {},
      headers: {},
      ip: '127.0.0.1',
      get: jest.fn().mockReturnValue('test-user-agent')
    };
    
    mockResponse = {
      json: responseJson,
      status: responseStatus
    };

    jest.clearAllMocks();
  });

  describe('register', () => {
    it('should register a new user successfully', async () => {
      const userData = {
        username: 'testuser',
        email: 'test@example.com',
        password: 'Test123!',
        userType: 'individual',
        firstName: 'Test',
        lastName: 'User'
      };

      mockRequest.body = userData;

      // Mock database responses
      mockQueryOne.mockResolvedValueOnce(null); // No existing user
      mockBcryptHash.mockResolvedValueOnce('hashed_password');
      mockExecute.mockResolvedValueOnce({ lastID: 1, changes: 1 });
      mockQueryOne.mockResolvedValueOnce({
        id: 1,
        username: userData.username,
        email: userData.email,
        user_type: userData.userType,
        first_name: userData.firstName,
        last_name: userData.lastName
      });
      mockJwtSign.mockReturnValueOnce('access_token' as any);
      mockJwtSign.mockReturnValueOnce('refresh_token' as any);
      mockExecute.mockResolvedValueOnce({ lastID: 1, changes: 1 });

      await authController.register(mockRequest as any, mockResponse as Response);

      expect(responseStatus).toHaveBeenCalledWith(201);
      expect(responseJson).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          data: expect.objectContaining({
            user: expect.objectContaining({
              username: userData.username,
              email: userData.email
            }),
            accessToken: 'access_token',
            refreshToken: 'refresh_token'
          })
        })
      );
    });

    it('should return error if user already exists', async () => {
      mockRequest.body = {
        username: 'existinguser',
        email: 'existing@example.com',
        password: 'Test123!',
        userType: 'individual'
      };

      mockQueryOne.mockResolvedValueOnce({ id: 1 }); // Existing user

      await expect(
        authController.register(mockRequest as any, mockResponse as Response)
      ).rejects.toThrow('Username or email already exists');
    });
  });

  describe('login', () => {
    it('should login user successfully', async () => {
      const loginData = {
        username: 'testuser',
        password: 'Test123!'
      };

      mockRequest.body = loginData;

      const mockUser = {
        id: 1,
        username: 'testuser',
        email: 'test@example.com',
        password_hash: 'hashed_password',
        user_type: 'individual',
        first_name: 'Test',
        last_name: 'User',
        is_active: 1
      };

      mockQueryOne.mockResolvedValueOnce(mockUser);
      mockBcryptCompare.mockResolvedValueOnce(true as never);
      mockJwtSign.mockReturnValueOnce('access_token' as any);
      mockJwtSign.mockReturnValueOnce('refresh_token' as any);
      mockExecute.mockResolvedValueOnce({ lastID: 1, changes: 1 });
      mockExecute.mockResolvedValueOnce({ lastID: 1, changes: 1 });

      await authController.login(mockRequest as any, mockResponse as Response);

      expect(responseJson).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          data: expect.objectContaining({
            user: expect.objectContaining({
              username: mockUser.username,
              email: mockUser.email
            }),
            accessToken: 'access_token',
            refreshToken: 'refresh_token'
          })
        })
      );
    });

    it('should return error for invalid credentials', async () => {
      mockRequest.body = {
        username: 'testuser',
        password: 'WrongPassword'
      };

      const mockUser = {
        id: 1,
        username: 'testuser',
        password_hash: 'hashed_password',
        is_active: 1
      };

      mockQueryOne.mockResolvedValueOnce(mockUser);
      mockBcryptCompare.mockResolvedValueOnce(false as never);

      await expect(
        authController.login(mockRequest as any, mockResponse as Response)
      ).rejects.toThrow('Invalid credentials');
    });

    it('should return error for inactive user', async () => {
      mockRequest.body = {
        username: 'testuser',
        password: 'Test123!'
      };

      mockQueryOne.mockResolvedValueOnce({
        id: 1,
        username: 'testuser',
        is_active: 0
      });

      await expect(
        authController.login(mockRequest as any, mockResponse as Response)
      ).rejects.toThrow('Account is inactive');
    });
  });

  describe('getCurrentUser', () => {
    it('should return current user data', async () => {
      mockRequest = {
        ...mockRequest,
        user: {
          id: 1,
          username: 'testuser',
          email: 'test@example.com',
          userType: 'individual'
        }
      };

      const mockUser = {
        id: 1,
        username: 'testuser',
        email: 'test@example.com',
        user_type: 'individual',
        first_name: 'Test',
        last_name: 'User',
        kyc_status: 'verified',
        is_verified: 1
      };

      mockQueryOne.mockResolvedValueOnce(mockUser);

      await authController.getCurrentUser(mockRequest as any, mockResponse as Response);

      expect(responseJson).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          data: expect.objectContaining({
            username: mockUser.username,
            email: mockUser.email
          })
        })
      );
    });

    it('should return error if not authenticated', async () => {
      mockRequest.user = undefined;

      await expect(
        authController.getCurrentUser(mockRequest as any, mockResponse as Response)
      ).rejects.toThrow('Not authenticated');
    });
  });
});
