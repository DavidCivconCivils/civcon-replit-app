// Fleet vehicles and DVSA MOT lookups.
import { type Express } from "express";
import { storage } from "../storage";
import { isAuthenticated } from "../auth";
import { ZodError } from "zod";
import { fromZodError } from "zod-validation-error";
import { isUniqueViolation } from "../dbTransaction";
import { isDvsaConfigured, fetchMotHistory, buildMotPayload } from "../dvsaScheduler";
import rateLimit, { ipKeyGenerator } from "express-rate-limit";
import { vehicleRequestSchema } from "./shared";
import { requirePermission } from "../permissions";

export function registerFleetRoutes(app: Express) {
  // ============== Vehicle / Fleet Management Routes ==============
  
  // Get all vehicles
  app.get('/api/vehicles', isAuthenticated, requirePermission('vehicles.view'), async (req: any, res) => {
    try {
      const vehicles = await storage.getVehicles();
      // Flag vehicles whose linked driver's login has been deactivated, so the fleet page can warn.
      const driverIds = Array.from(new Set(vehicles.map(v => v.driverUserId).filter((id): id is string => !!id)));
      const drivers = await Promise.all(driverIds.map(id => storage.getUser(id)));
      const inactiveDrivers = new Set(driverIds.filter((_, i) => drivers[i]?.isActive === false));
      res.json(vehicles.map(v => ({ ...v, driverInactive: !!v.driverUserId && inactiveDrivers.has(v.driverUserId) })));
    } catch (error) {
      console.error('Error fetching vehicles:', error);
      res.status(500).json({ message: 'Failed to fetch vehicles' });
    }
  });
  // Get single vehicle
  app.get('/api/vehicles/:id(\\d+)', isAuthenticated, requirePermission('vehicles.view'), async (req: any, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) return res.status(400).json({ message: 'Invalid vehicle ID' });
      const vehicle = await storage.getVehicle(id);
      if (!vehicle) {
        return res.status(404).json({ message: 'Vehicle not found' });
      }
      res.json(vehicle);
    } catch (error) {
      console.error('Error fetching vehicle:', error);
      res.status(500).json({ message: 'Failed to fetch vehicle' });
    }
  });
  // Create vehicle
  app.post('/api/vehicles', isAuthenticated, requirePermission('vehicles.manage'), async (req: any, res) => {
    try {
      const validatedData = vehicleRequestSchema.parse(req.body);
      if (validatedData.driverUserId && !(await storage.getUser(validatedData.driverUserId))) {
        return res.status(400).json({ message: 'The linked driver account does not exist' });
      }
      const vehicle = await storage.createVehicle(validatedData);
      res.status(201).json(vehicle);
    } catch (error) {
      if (error instanceof ZodError) {
        const validationError = fromZodError(error);
        return res.status(400).json({ message: validationError.message });
      }
      if (isUniqueViolation(error)) {
        return res.status(409).json({ message: 'A vehicle with this registration already exists' });
      }
      console.error('Error creating vehicle:', error);
      res.status(500).json({ message: 'Failed to create vehicle' });
    }
  });
  // Update vehicle
  app.patch('/api/vehicles/:id(\\d+)', isAuthenticated, requirePermission('vehicles.manage'), async (req: any, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) return res.status(400).json({ message: 'Invalid vehicle ID' });
      const validatedData = vehicleRequestSchema.partial().parse(req.body);
      if (validatedData.driverUserId && !(await storage.getUser(validatedData.driverUserId))) {
        return res.status(400).json({ message: 'The linked driver account does not exist' });
      }
      const vehicle = await storage.updateVehicle(id, validatedData);
      if (!vehicle) {
        return res.status(404).json({ message: 'Vehicle not found' });
      }
      res.json(vehicle);
    } catch (error) {
      if (error instanceof ZodError) {
        const validationError = fromZodError(error);
        return res.status(400).json({ message: validationError.message });
      }
      if (isUniqueViolation(error)) {
        return res.status(409).json({ message: 'A vehicle with this registration already exists' });
      }
      console.error('Error updating vehicle:', error);
      res.status(500).json({ message: 'Failed to update vehicle' });
    }
  });
  // Delete vehicle
  app.delete('/api/vehicles/:id(\\d+)', isAuthenticated, requirePermission('vehicles.manage'), async (req: any, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) return res.status(400).json({ message: 'Invalid vehicle ID' });
      const success = await storage.deleteVehicle(id);
      if (!success) {
        return res.status(404).json({ message: 'Vehicle not found' });
      }
      res.json({ message: 'Vehicle deleted successfully' });
    } catch (error) {
      console.error('Error deleting vehicle:', error);
      res.status(500).json({ message: 'Failed to delete vehicle' });
    }
  });
  // Get cached MOT data for a vehicle with smart refresh logic
  app.get('/api/vehicles/:id(\\d+)/mot-data', isAuthenticated, requirePermission('vehicles.view'), async (req: any, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) return res.status(400).json({ message: 'Invalid vehicle ID' });
      const vehicle = await storage.getVehicle(id);
      
      if (!vehicle) {
        return res.status(404).json({ message: 'Vehicle not found' });
      }
      
      const now = new Date();
      const hasCachedData = vehicle.motData && vehicle.motDataFetchedAt;
      const cacheAge = vehicle.motDataFetchedAt ? new Date(vehicle.motDataFetchedAt) : null;
      
      // Refresh when there is no cached copy, or it is older than a day (mileage,
      // retests and early renewals change while an MOT is still valid).
      const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
      const needsRefresh = !hasCachedData || !cacheAge || cacheAge < oneDayAgo;

      if (needsRefresh && isDvsaConfigured()) {
        const result = await fetchMotHistory(vehicle.registration);
        if (result.status === 'ok') {
          const motDataPayload = buildMotPayload(result.vehicle, vehicle);
          await storage.updateVehicle(id, {
            motData: motDataPayload,
            motDataFetchedAt: now,
            fuelType: motDataPayload.fuelType || vehicle.fuelType,
            engineSize: motDataPayload.engineSize || vehicle.engineSize,
            colour: motDataPayload.colour || vehicle.colour,
            motDate: motDataPayload.motExpiry || vehicle.motDate
          });
          return res.json({ ...motDataPayload, cached: false, fetchedAt: now.toISOString() });
        }
        if (result.status === 'error') {
          console.error('DVSA MOT refresh failed:', result.error);
        }
      } else if (needsRefresh && !hasCachedData) {
        return res.json({
          registration: vehicle.registration,
          make: vehicle.make,
          model: vehicle.model,
          colour: vehicle.colour || '',
          fuelType: vehicle.fuelType || '',
          engineSize: vehicle.engineSize || '',
          motExpiry: vehicle.motDate,
          latestMileage: null,
          motTests: [],
          cached: false,
          message: 'DVSA API not configured'
        });
      }
      
      // Return cached data if available
      if (hasCachedData && vehicle.motData) {
        const cachedData = vehicle.motData as any;
        return res.json({
          ...cachedData,
          cached: true,
          fetchedAt: vehicle.motDataFetchedAt ? new Date(vehicle.motDataFetchedAt).toISOString() : null
        });
      }
      
      // Return basic vehicle data as fallback
      res.json({
        registration: vehicle.registration,
        make: vehicle.make,
        model: vehicle.model,
        colour: vehicle.colour || '',
        fuelType: vehicle.fuelType || '',
        engineSize: vehicle.engineSize || '',
        motExpiry: vehicle.motDate,
        latestMileage: null,
        motTests: [],
        cached: false,
        message: 'No MOT data available'
      });
      
    } catch (error) {
      console.error('Error fetching vehicle MOT data:', error);
      res.status(500).json({ message: 'Failed to fetch vehicle MOT data' });
    }
  });
  // ============== DVSA Vehicle Lookup (MOT API) ==============

  // Each lookup spends DVSA API quota, so it is rate limited per user.
  const vehicleLookupLimiter = rateLimit({
    windowMs: 60 * 1000,
    limit: 20,
    keyGenerator: (req: any) => req.user?.id ?? ipKeyGenerator(req.ip ?? ""),
    message: { message: 'Too many vehicle lookups. Please wait a minute and try again.' },
  });
  app.get('/api/vehicle-lookup', isAuthenticated, requirePermission('vehicles.view'), vehicleLookupLimiter, async (req: any, res) => {
    try {
      const registration = (req.query.registration as string || '').toUpperCase().replace(/\s+/g, '');
      if (!/^[A-Z0-9]{2,8}$/.test(registration)) {
        return res.status(400).json({ message: 'Please provide a valid registration number' });
      }
      if (!isDvsaConfigured()) {
        return res.status(503).json({ message: 'DVSA API not configured. Please add your API credentials.' });
      }

      const result = await fetchMotHistory(registration);
      if (result.status === 'not_found') {
        return res.status(404).json({ message: 'Vehicle not found. Please check the registration number.' });
      }
      if (result.status === 'error') {
        console.error('DVSA lookup failed:', result.error);
        return res.status(503).json({ message: 'DVSA service temporarily unavailable' });
      }

      const payload = buildMotPayload(result.vehicle, { registration });
      res.json({ ...payload, taxExpiry: null }); // the MOT API has no tax data
    } catch (error) {
      console.error('Vehicle lookup error:', error);
      res.status(500).json({ message: 'Failed to lookup vehicle' });
    }
  });
}
