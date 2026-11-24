// Required fields beyond species come exclusively from GET /context validation metadata.
export const schemas={
 animals:[['speciesId','Вид животного','lookup','species'],['name','Кличка / обозначение'],['breedId','Порода','lookup','breeds'],['sex','Пол','select',[['','Не указан'],['MALE','Самец'],['FEMALE','Самка']]],['birthDate','Дата рождения','date'],['approximateAge','Приблизительный возраст'],['color','Окрас'],['identifier','Чип / бирка / идентификатор'],['passportNumber','Номер ветеринарного паспорта'],['comment','Комментарий','textarea']],
 owners:[['type','Тип владельца','select',[['PERSON','Физическое лицо'],['LEGAL_ENTITY','Юридическое лицо'],['FARM','Хозяйство']]],['name','ФИО / наименование'],['phone','Телефон','tel'],['email','E-mail','email'],['address','Адрес'],['region','Регион'],['locality','Населённый пункт']],
 vaccines:[['name','Название'],['manufacturerId','Производитель','entity','manufacturers'],['diseaseId','Заболевание / назначение','entity','diseases'],['dosage','Дозировка'],['unit','Единица измерения'],['administrationRoute','Способ введения'],['batch','Серия / партия'],['expiryDate','Срок годности','date'],['status','Статус','lookup','vaccineStatuses']],
 diseases:[['name','Название'],['code','Код'],['description','Описание','textarea'],['status','Статус','lookup','dictionaryStatuses']],
 manufacturers:[['name','Название'],['country','Страна'],['address','Адрес'],['status','Статус','lookup','dictionaryStatuses']],
 vaccination:[['diseaseId','Заболевание / цель','entity','diseases'],['vaccineId','Препарат / вакцина','entity','vaccines'],['batch','Серия / партия'],['date','Дата проведения','date'],['time','Время проведения','time'],['dose','Доза'],['unit','Единица измерения','lookup','units'],['administrationRoute','Способ введения','lookup','administrationRoutes'],['animalCount','Количество животных','number'],['specialistId','Ветеринарный специалист','lookup','specialists'],['departmentId','Подразделение','lookup','departments'],['address','Адрес проведения'],['comment','Комментарий','textarea']]
};
export const titles={animals:'Животные',owners:'Владельцы',acts:'Акты',vaccines:'Вакцины / препараты',diseases:'Заболевания',manufacturers:'Производители'};
export const columns={
 animals:[['identifier','Идентификатор'],['speciesName','Вид'],['name','Кличка / обозначение'],['breedName','Порода'],['ownerName','Владелец'],['passportNumber','Паспорт'],['lastVaccinationDate','Последняя вакцинация']],
 owners:[['name','Владелец'],['typeName','Тип'],['phone','Телефон'],['email','E-mail'],['region','Регион']],
 acts:[['number','Номер'],['vaccinationDate','Дата вакцинации'],['animalName','Животное'],['ownerName','Владелец'],['diseaseName','Заболевание'],['vaccineName','Вакцина'],['status','Статус']],
 vaccines:[['name','Название'],['manufacturerName','Производитель'],['diseaseName','Назначение'],['dosage','Дозировка'],['status','Статус']],
 diseases:[['name','Название'],['code','Код'],['status','Статус']],manufacturers:[['name','Название'],['country','Страна'],['status','Статус']]
};
