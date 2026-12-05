import { formatVnd } from '../utils/fine.js';

export function statisticsController(service) {
  return {
    index(req, res) {
      return res.render('statistics/index', {
        pageTitle: 'Thống kê',
        ...service.dashboard(),
        formatVnd,
      });
    },
  };
}
