import { RequestMethod } from '@nestjs/common';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { deriveActivityRecords } from './activity-records';
import { Test, TestingModule } from '@nestjs/testing';
import { ActivitiesService } from './activities.service';
import { ActivitiesController } from './activities.controller';

describe('ActivitiesController', () => {
  let controller: ActivitiesController;
  const records = jest.fn();

  beforeEach(async () => {
    records.mockReset();
    const module: TestingModule = await Test.createTestingModule({
      controllers: [ActivitiesController],
      providers: [{ provide: ActivitiesService, useValue: { records } }],
    }).compile();

    controller = module.get<ActivitiesController>(ActivitiesController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
  it('exposes GET /activities/records and delegates to the read-only service calculation', async () => {
    const result = deriveActivityRecords([]);
    records.mockResolvedValue(result);
    // Inspect Nest's decorator metadata without invoking an unbound method.
    // eslint-disable-next-line @typescript-eslint/unbound-method
    const handler = ActivitiesController.prototype.records;
    expect(Reflect.getMetadata(PATH_METADATA, ActivitiesController)).toBe(
      'activities',
    );
    expect(Reflect.getMetadata(PATH_METADATA, handler)).toBe('records');
    expect(Reflect.getMetadata(METHOD_METADATA, handler)).toBe(
      RequestMethod.GET,
    );
    expect(await controller.records(1)).toEqual(result);
    expect(records).toHaveBeenCalledTimes(1);
  });
});
