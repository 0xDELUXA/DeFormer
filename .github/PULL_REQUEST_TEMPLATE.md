## Summary
What this pull request changes and why.

## Test plan
How you checked it (for example `pixi run test`, the MoisesDB evaluation of the released checkpoints, and a separation or training run if the model code changed).

## Checklist
- [ ] `pixi run test` passes
- [ ] `pixi run check-headers` passes
- [ ] Documentation updated if behaviour or APIs changed
- [ ] Released checkpoints still load and give the same outputs (if `deformer/model/` changed)
- [ ] MoisesDB scores of the released checkpoints unchanged on `main` vs. this branch, table pasted above (if the separation path changed; see CONTRIBUTING.md)
- [ ] I have signed the [CLA](https://code.facebook.com/cla)
