# 温室传感器布点参考

本文为运城番茄日光温室三维布点的设计参考，不是现场施工图或统一标准。实际安装前应结合番茄冠层高度、滴灌位置、通风/加温设备、棚体阴影和传感器说明书复核。模型中的点位应标为“模拟/建议”，不能显示为真实在线设备。

## 布点原则

- **空气温度与相对湿度：**优先放在作物冠层高度附近，选能代表生产区的位置；探头使用辐射罩或通风防护，避开直射阳光、加温器、风口、风机、进风口及局部气流。温室内环境具有空间差异，单个点位只代表局部；长棚可按西端、中部、东端等区域设置多个模拟测点，现场数量需按棚内梯度复核。
- **土壤/基质水分：**探头应位于代表性根区，确保与土壤紧密接触，并避开安装造成的空隙。可在代表性位置使用不同根区深度的探头；明尼苏达大学推广资料给出的通用做法是将一对探头放在有效根区深度约三分之一和三分之二处，同时监测多个有代表性的位置。具体深度应由番茄根系、土壤、垄高和灌溉制度决定。
- **光照：**先明确测量目的。若展示冠层接收光照，传感器应水平放在冠层顶部附近，避免被作物、结构或设备长期遮挡；若测量冠层内部的光分布，则应在目标冠层深度布置多个测点。DLI/PAR 研究通常优先使用量子传感器；现有系统的 lux 可继续作为模拟字段，但不应直接等同于植物有效光合辐射。
- **根区温度（可选）：**若增加该数据，测点应落在代表性根区；除非专门研究灌溉影响，否则避开滴头紧邻位置与棚边等非代表位置。
- **生长阶段：**空气与光照测点高度应能相对冠层调整或在模型中显式记录。固定设备安装高度和冠层参考高度是不同字段，不应混为一谈。

## 对三维模型的建议

模型坐标使用米，约定棚长为 X、棚内横向为 Y、高度为 Z；每个设备位置关联温室与空间区域，并记录安装高度、测量对象、点位状态（建议/模拟/现场确认）。空气点使用冠层高度与防直晒/避风口约束；土壤点落在垄内代表性根区并关联垄号；光照点位注明是冠层顶部还是冠层内部。尺寸变更时，点位根据棚体和垄布局重新校验是否仍在有效空间内。

## 来源

1. University of Alaska Fairbanks Cooperative Extension, *Controlling the Greenhouse Environment*: https://www.uaf.edu/ces/publications/database/gardening/controlling-greenhouse-environment.php
2. NCERA-101, *Controlled Environment Guidelines*: https://ncera.phytotron.ncsu.edu/wp-content/uploads/sites/6/2017/05/Greenhouse-Guidelines.pdf
3. University of Minnesota Extension, *Soil moisture sensors for irrigation scheduling*: https://extension.umn.edu/natural-resources/conservation/agricultural-soil-and-water/irrigation/soil-moisture-sensors-for-irrigation-scheduling
4. Purdue Extension, *Measuring Light in the Greenhouse*: https://ag.purdue.edu/department/hla/extension/extension-publications-library/_docs/ho-297-w.pdf
5. Michigan State University Extension, *Tips for using light sensors*: https://msu-prod-2.dotcms.cloud/resources/tips_for_using_light_sensors
6. S. Kjaersgaard et al., *Spatial variability of light in greenhouse crops* (open access): https://pmc.ncbi.nlm.nih.gov/articles/PMC4567830/
