// As heal-silent-site.mjs, with no model provider.
import { silentSite, sitePage } from './heal-site.mjs';

export const pageFactory = () => sitePage(silentSite);
