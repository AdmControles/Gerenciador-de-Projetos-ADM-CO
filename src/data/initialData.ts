import {
  BusinessArea,
  DemandItem,
  DemandLogEntry,
  Developer,
} from '../types/portal';

export const DEVELOPERS_HIERARCHY: Developer[] = [
  {
    id: 'miguel-marques',
    name: 'Miguel Marques',
    shortName: 'Miguel',
    hierarchyOrder: 1,
    role: 'Desenvolvedor BI',
    email: 'miguel.marques@empresa.com',
  },
  {
    id: 'ramon-pacheco',
    name: 'Ramon Pacheco',
    shortName: 'Ramon',
    hierarchyOrder: 2,
    role: 'Desenvolvedor BI',
    email: 'ramon.pacheco@empresa.com',
  },
  {
    id: 'gabriel-maciel',
    name: 'Gabriel Maciel',
    shortName: 'Gabriel',
    hierarchyOrder: 3,
    role: 'Desenvolvedor BI',
    email: 'gabriel.maciel@empresa.com',
  },
  {
    id: 'guilherme-pardo',
    name: 'Guilherme Pardo',
    shortName: 'Guilherme',
    hierarchyOrder: 4,
    role: 'Desenvolvedor BI',
    email: 'guilherme.pardo@empresa.com',
  },
];

export const INITIAL_BUSINESS_AREAS: BusinessArea[] = [
  {id: 'pessoas-seguranca', name: 'Pessoas e Segurança', defaultDeveloperId: 'miguel-marques'},
  {id: 'real-estate', name: 'Real Estate', defaultDeveloperId: 'miguel-marques'},
  {id: 'graos-agro', name: 'Grãos e Agropecuária', defaultDeveloperId: 'ramon-pacheco'},
  {id: 'gestao-estoque', name: 'Gestão de Estoque & Almoxarifado', defaultDeveloperId: 'gabriel-maciel'},
  {id: 'recebimento-expedicao', name: 'Recebimento e Expedição', defaultDeveloperId: 'ramon-pacheco'},
  {id: 'apontamento-producao', name: 'Apontamento de Produção', defaultDeveloperId: 'gabriel-maciel'},
  {id: 'controladoria-ativo', name: 'Controladoria & Ativo Imobilizado', defaultDeveloperId: 'guilherme-pardo'},
  {id: 'ciex-facilities', name: 'CIEX Facilities', defaultDeveloperId: 'guilherme-pardo'},
  {id: 'adm-co', name: 'ADM & CO', defaultDeveloperId: 'miguel-marques'},
];

export const INITIAL_DEMANDS: DemandItem[] = [];

export const INITIAL_LOGS: DemandLogEntry[] = [];
