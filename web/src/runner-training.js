export function weeklyComparison(training, offset = 0) {
  const number = value => Number(value || 0).toLocaleString('zh-CN', { maximumFractionDigits: 2 });
  if (training.previousKm > 0) {
    const difference = Math.round((training.km - training.previousKm) * 100) / 100;
    if (!difference) return '和上一周期一样稳稳向前。';
    const label = offset === 0 ? '比上周同期' : '比上一周';
    return label + (difference > 0 ? '多跑了' : '少跑了') + ' ' + number(Math.abs(difference)) + ' 公里，按自己的节奏就好。';
  }
  if (!(training.km > 0)) return '不赶进度，找到适合自己的节奏。';
  return offset === 0 ? '上周同期没有记录，这周已重新出发。' : '上一周没有记录，该周完成了 ' + number(training.km) + ' 公里。';
}
