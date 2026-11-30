// The workflow passes, but its heading read has a different form.
import { rewordedSite, scriptedProvider, selectorAnswer, sitePage } from './heal-site.mjs';

export const pageFactory = () => sitePage(rewordedSite);
export const provider = scriptedProvider(selectorAnswer);
