// The workflow passes, but its heading moved to an h2, so its h1 read
// matches nothing. The provider answers with a patch that reads the h2.
import { extractAnswer, scriptedProvider, silentSite, sitePage } from './heal-site.mjs';

export const pageFactory = () => sitePage(silentSite);
export const provider = scriptedProvider(extractAnswer);
