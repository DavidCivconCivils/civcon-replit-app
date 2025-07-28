import { differenceInDays, parseISO } from 'date-fns';

export interface OrderPerformanceMetrics {
  performanceStatus: 'on-time' | 'last-minute';
  daysBeforeDelivery: number;
  performanceColor: 'green' | 'red';
  performanceLabel: string;
}

export interface UserPerformanceStats {
  totalOrders: number;
  onTimeOrders: number;
  lastMinuteOrders: number;
  onTimePercentage: number;
  lastMinutePercentage: number;
}

/**
 * Calculate order performance based on creation date and delivery date
 * @param createdAt - Order creation date (ISO string or Date)
 * @param deliveryDate - Delivery date (ISO string or Date)
 */
export function calculateOrderPerformance(
  createdAt: string | Date,
  deliveryDate: string | Date
): OrderPerformanceMetrics {
  const created = typeof createdAt === 'string' ? parseISO(createdAt) : createdAt;
  const delivery = typeof deliveryDate === 'string' ? parseISO(deliveryDate) : deliveryDate;
  
  const daysBeforeDelivery = differenceInDays(delivery, created);
  
  // 1 day or same day = last minute (red)
  // 2+ days = on time (green)
  const isLastMinute = daysBeforeDelivery <= 1;
  
  return {
    performanceStatus: isLastMinute ? 'last-minute' : 'on-time',
    daysBeforeDelivery,
    performanceColor: isLastMinute ? 'red' : 'green',
    performanceLabel: isLastMinute ? 'Last minute order' : 'On time'
  };
}

/**
 * Calculate performance stats for a user's orders
 * @param orders - Array of orders with createdAt and deliveryDate
 */
export function calculateUserPerformanceStats(
  orders: Array<{ createdAt: string | Date; deliveryDate: string | Date }>
): UserPerformanceStats {
  if (orders.length === 0) {
    return {
      totalOrders: 0,
      onTimeOrders: 0,
      lastMinuteOrders: 0,
      onTimePercentage: 0,
      lastMinutePercentage: 0
    };
  }

  const performances = orders.map(order => 
    calculateOrderPerformance(order.createdAt, order.deliveryDate)
  );

  const onTimeOrders = performances.filter(p => p.performanceStatus === 'on-time').length;
  const lastMinuteOrders = performances.filter(p => p.performanceStatus === 'last-minute').length;
  
  return {
    totalOrders: orders.length,
    onTimeOrders,
    lastMinuteOrders,
    onTimePercentage: Math.round((onTimeOrders / orders.length) * 100),
    lastMinutePercentage: Math.round((lastMinuteOrders / orders.length) * 100)
  };
}

/**
 * Get performance stats for all users
 * @param orders - Array of orders with user information
 */
export function calculateTeamPerformanceStats(
  orders: Array<{ 
    createdAt: string | Date; 
    deliveryDate: string | Date;
    requestedById?: string;
    requestedBy?: { id: string; firstName?: string; lastName?: string; email: string };
  }>
): Record<string, UserPerformanceStats & { userName: string; userEmail: string }> {
  const userOrders: Record<string, Array<{ createdAt: string | Date; deliveryDate: string | Date }> & { userName: string; userEmail: string }> = {};

  // Group orders by user
  orders.forEach(order => {
    const userId = order.requestedById || order.requestedBy?.id;
    if (!userId) return;

    if (!userOrders[userId]) {
      userOrders[userId] = [] as any;
      userOrders[userId].userName = order.requestedBy?.firstName && order.requestedBy?.lastName 
        ? `${order.requestedBy.firstName} ${order.requestedBy.lastName}`
        : order.requestedBy?.email || 'Unknown User';
      userOrders[userId].userEmail = order.requestedBy?.email || '';
    }

    userOrders[userId].push({
      createdAt: order.createdAt,
      deliveryDate: order.deliveryDate
    });
  });

  // Calculate stats for each user
  const result: Record<string, UserPerformanceStats & { userName: string; userEmail: string }> = {};
  
  Object.entries(userOrders).forEach(([userId, orders]) => {
    const stats = calculateUserPerformanceStats(orders);
    result[userId] = {
      ...stats,
      userName: (orders as any).userName,
      userEmail: (orders as any).userEmail
    };
  });

  return result;
}