import { IsDateString, IsEnum, IsOptional } from 'class-validator';
import { ActivityType, Exercise } from '../activity.types';
import { ActivityMetricsDto } from './activity-metrics.dto';

export { ActivityType } from '../activity.types';

export class CreateActivityDto extends ActivityMetricsDto {
  @IsEnum(ActivityType)
  activityType: ActivityType;

  @IsOptional()
  @IsEnum(Exercise)
  exercise?: Exercise | null;

  @IsDateString()
  date: string;
}
