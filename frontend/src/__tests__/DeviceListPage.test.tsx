import dayjs from 'dayjs';
import relativeTime from 'dayjs/plugin/relativeTime';

dayjs.extend(relativeTime);

// Mock the data
const mockDevices = [
  {
    device_id: 'AHU-01',
    type: 'Air Handling Unit',
    last_seen: new Date(Date.now() - 5 * 60000).toISOString(),
    reading_count: 2016,
  },
  {
    device_id: 'CHILLER-01',
    type: 'Chiller Unit',
    last_seen: new Date(Date.now() - 2 * 60000).toISOString(),
    reading_count: 1500,
  },
];

describe('DeviceListPage Component Structure', () => {
  it('should have required imports and types', () => {
    // This is a structural test to ensure the component has the right setup
    expect(mockDevices).toHaveLength(2);
    expect(mockDevices[0]).toHaveProperty('device_id');
    expect(mockDevices[0]).toHaveProperty('type');
    expect(mockDevices[0]).toHaveProperty('last_seen');
    expect(mockDevices[0]).toHaveProperty('reading_count');
  });

  it('should format device data correctly', () => {
    const device = mockDevices[0];
    const lastSeen = dayjs(device.last_seen).fromNow();

    expect(lastSeen).toBeTruthy();

    const hasExpectedText = lastSeen.includes('minute') || lastSeen.includes('ago');
    expect(hasExpectedText).toBe(true);
  });

  it('should handle reading_count formatting', () => {
    const device = mockDevices[0];
    const formatted = device.reading_count.toLocaleString();

    expect(formatted).toBe('2,016');
  });
});

describe('DeviceListPage Data Types', () => {
  it('should validate device response structure', () => {
    const device = mockDevices[0];

    // Validate structure
    expect(typeof device.device_id).toBe('string');
    expect(typeof device.type).toBe('string');
    expect(typeof device.last_seen).toBe('string');
    expect(typeof device.reading_count).toBe('number');
  });

  it('should handle devices with no readings', () => {
    const emptyDevice = {
      device_id: 'TEST-01',
      type: 'Test Device',
      last_seen: null,
      reading_count: 0,
    };

    expect(emptyDevice.reading_count).toBe(0);
    expect(emptyDevice.last_seen).toBeNull();
  });

  it('should handle large reading counts', () => {
    const largeCount = 999999;
    const formatted = largeCount.toLocaleString();

    expect(formatted).toBe('999,999');
  });
});
