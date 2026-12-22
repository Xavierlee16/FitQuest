import { IsDateString, IsEnum, ValidateIf } from 'class-validator';
import { ActivityType, Exercise } from '../activity.types';
import { ActivityMetricsDto } from './activity-metrics.dto';

export class UpdateActivityDto extends ActivityMetricsDto {
  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsEnum(ActivityType)
  activityType?: ActivityType;

  @ValidateIf((_, value: unknown) => value != null)
  @IsEnum(Exercise)
  exercise?: Exercise | null;

  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsDateString()
  date?: string;
}
