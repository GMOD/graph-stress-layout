# How it works

- In a component with a seeded backbone, `stressPlacement` draws the backbone
  straight and places every other node against it:
  - A node whose id starts with `ROUTE_ID`, a deletion's route, arches above the
    backbone. Everything else hangs below it
  - An allele longer than its gap is a loop. It leaves the backbone along two
    straight legs, tangent to the arc that closes it
  - With `options.loopsToScale`, each loop is as long as the same bases of
    backbone and 40 px more, so the longer of two holds more bases and one of a
    few bases can be seen. No loop is drawn longer to go round another
  - Up to twelve loops near one another are weighed together. The fewest
    crossings come first, then keeping apart, then standing side by side with
    room for a name between and both legs at 30 degrees or more to the backbone
  - An allele near its gap's length follows an arch below the backbone, and a
    much shorter one hangs on its links
  - A piece takes the first of its possible places that crosses nothing, and
    where every one crosses, the one that crosses least. The pieces are placed
    again in up to six orders, and the order with the fewest crossings is kept
- `options.pane` is where the drawing will be shown: its width and height in px,
  and how many px apart two lines read as two. The placement spaces lines for
  the scale the drawing is fitted to it at. With `unitsPerPx`, the scale is the
  host's, and the loops are drawn at one share of their length that fits the
  height. Without a pane, lines are 15 drawn units apart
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
