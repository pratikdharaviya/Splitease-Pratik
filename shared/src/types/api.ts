export interface ApiSuccess<T> {
  success: true;
  data: T;
}

export interface ApiError {
  success: false;
  error: {
    message: string;
    code?: string;
    details?: unknown;
  };
}

export type ApiResponse<T> = ApiSuccess<T> | ApiError;

export type DatabaseStatus = 'connected' | 'connecting' | 'disconnected' | 'disconnecting';

export interface HealthStatus {
  status: 'ok' | 'degraded';
  service: 'spliteasy-api';
  environment: string;
  database: DatabaseStatus;
  timestamp: string;
}
