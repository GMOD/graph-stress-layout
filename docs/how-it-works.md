# How it works

- In a component with a seeded backbone, `stressPlacement` draws the backbone
  straight and places every other node against it:
  - A node whose id starts with `ROUTE_ID`, a deletion's route, arches above the
    backbone. Everything else hangs below it
  - An allele longer than its gap is a loop, as long as the same bases of
    backbone. It leaves the backbone along two straight legs, tangent to the arc
    that closes it
  - Loops on the same feet go one inside the other where they fit, and otherwise
    stand side by side, each in its own share of the turn below the foot
  - An allele near its gap's length follows an arch below the backbone, and a
    much shorter one hangs on its links
  - A piece takes the first of its possible places that crosses nothing, and
    where every one crosses, the one that crosses least. The pieces are placed
    again in up to six orders, and the order with the fewest crossings is kept
- `options.laneGap` is how far apart, in drawn units, two lines read as two. It
  defaults to 15, and a graph drawn at many units a pixel needs more
- A component with no backbone gets a stress layout by stochastic gradient
  descent ([Zheng, Pawar & Goodman 2019](#references)). As in odgi's path-guided
  SGD ([Heumos et al. 2024](#references)), random walks along the graph set the
  target distances, so the layout draws a repeat's loop as a ring whose
  circumference is the loop's drawn length

## References

- Zheng, J. X., Pawar, S., & Goodman, D. F. (2019). Graph drawing by stochastic
  gradient descent. _IEEE Transactions on Visualization and Computer Graphics_,
  25(9), 2738–2748. https://doi.org/10.1109/TVCG.2018.2859997
- Heumos, S., Guarracino, A., Schmelzle, J.-N. M., Li, J., Zhang, Z., Hagmann,
  J., Nahnsen, S., Prins, P., & Garrison, E. (2024). Pangenome graph layout by
  Path-Guided Stochastic Gradient Descent. _Bioinformatics_, 40(7), btae363.
  https://doi.org/10.1093/bioinformatics/btae363
