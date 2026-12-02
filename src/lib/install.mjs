// What the site installs from a product's release is the engine's install tool
// (zurp-o-matic/install/install.mjs): the contract with the members, the ESP Web Tools manifest's
// validation and its chip families, the bench, the .hex and .img.xz links, the paths in dist/ and
// what a page places. The site writes none of these rules; its modules import the tool from here.
export * from '../../zurp-o-matic/install/install.mjs';
