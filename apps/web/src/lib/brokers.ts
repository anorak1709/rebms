import {
  BrokerProfileDetail,
  RequirementMatch,
  BrokerSummaryForAdmin,
  RequirementDetail,
  RequirementPage,
  type CreateRequirementRequest,
  type UpdateBrokerConfigRequest,
} from '@rebms/shared';
import { z } from 'zod';
import { apiGet, apiSend } from './api';

const BrokerList = z.array(BrokerSummaryForAdmin);

export const fetchBrokers = () => apiGet('/brokers', BrokerList);
export const fetchBroker = (id: string) => apiGet(`/brokers/${id}`, BrokerProfileDetail);

export const updateBrokerConfig = (id: string, body: UpdateBrokerConfigRequest) =>
  apiSend(`/brokers/${id}/config`, BrokerProfileDetail, { method: 'PATCH', body });

export const setLicenceVerified = (id: string, verified: boolean, remarks?: string) =>
  apiSend(`/brokers/${id}/licence`, BrokerProfileDetail, {
    method: 'POST',
    body: { verified, ...(remarks ? { remarks } : {}) },
  });

export const fetchRequirements = (unassignedOnly = false) =>
  apiGet(`/requirements${unassignedOnly ? '?unassignedOnly=true' : ''}`, RequirementPage);

export const createRequirement = (body: CreateRequirementRequest) =>
  apiSend('/requirements', RequirementDetail, { method: 'POST', body });

export const assignRequirement = (id: string, brokerProfileId: string, reason: string) =>
  apiSend(`/requirements/${id}/assign`, RequirementDetail, {
    method: 'POST',
    body: { brokerProfileId, reason },
  });

export const rerouteRequirement = (id: string) =>
  apiSend(`/requirements/${id}/reroute`, RequirementDetail, { method: 'POST' });

const MatchList = z.array(RequirementMatch);

export const fetchMatches = (requirementId: string) =>
  apiGet(`/requirements/${requirementId}/matches`, MatchList);

export const refreshMatches = (requirementId: string) =>
  apiSend(`/requirements/${requirementId}/matches/refresh`, MatchList, { method: 'POST' });
