


select 
Personal personal,
Usuario id_buk,
concat(Nombre, ' ', ApellidoPaterno,'', ApellidoMaterno) nombre,
departamento departamento,
registro2 rfc,
Fuente fuente
 from Lito.dbo.Personal where estatus='ALTA'