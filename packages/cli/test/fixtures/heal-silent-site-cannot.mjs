// As heal-silent-site.mjs, but the model finds no patch.
import { cannotHeal, scriptedProvider, silentSite, sitePage } from './heal-site.mjs';

export const pageFactory = () => sitePage(silentSite);
export const provider = scriptedProvider(cannotHeal);
