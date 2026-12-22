import {
  ArgumentMetadata,
  BadRequestException,
  ParseIntPipe,
} from '@nestjs/common';
import { POSTGRES_INT_MAX } from './numeric-limits';

export class DatabaseIdPipe extends ParseIntPipe {
  async transform(value: string, metadata: ArgumentMetadata): Promise<number> {
    const id = await super.transform(value, metadata);
    if (!Number.isSafeInteger(id) || id <= 0 || id > POSTGRES_INT_MAX)
      throw new BadRequestException('ID must be a positive PostgreSQL integer');
    return id;
  }
}
